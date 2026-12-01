<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'
import MapPublicationBadge from '../components/MapPublicationBadge.vue'
import MapsPageHeader from '../components/MapsPageHeader.vue'
import MapPreview from '../components/MapPreview.vue'
import RegionalMap from '../components/RegionalMap.vue'
import { mapColor, regionColor } from '../components/regionColors'
import { boundariesApi } from '../api/boundaries.api'
import { layersApi } from '../api/layers.api'
import { boundaryLevels, type BoundaryLevel } from '../types/boundaries.types'
import type { MapCollection, MapLayer } from '../types/layers.types'
import { canViewBoundaries } from '../permissions'
import { mapFeatureId } from '../types/maps.types'
import { useMapsStore } from '../stores/maps.store'
import { useAuthStore } from '@/stores/auth'
import { getApiError } from '@/shared/api/errors'

interface BoundaryEntry {
  id: number
  name: string
  code: string | null
  province?: string
  region?: string
  color: string
}

const store = useMapsStore()
const auth = useAuthStore()
const route = useRoute()
const { boundaries, visibleIds: regionalVisibleIds } = storeToRefs(store)
const regionalMap = useTemplateRef<InstanceType<typeof RegionalMap>>('regionalMap')
const territorialMap = useTemplateRef<InstanceType<typeof MapPreview>>('territorialMap')
const list = useTemplateRef<HTMLUListElement>('list')
const availableLevels = computed(() =>
  boundaryLevels.filter(
    ({ id, permission }) =>
      auth.hasPermission(`${permission}.view`) &&
      (id === 'region' || auth.hasPermission('maps.view')),
  ),
)
const level = shallowRef<BoundaryLevel>(
  availableLevels.value.find(({ id }) => id === route.query.level)?.id ??
    availableLevels.value[0]?.id ??
    'region',
)
const levelLabel = computed(() => availableLevels.value.find(({ id }) => id === level.value)?.label)
const boundaryLabel = computed(() =>
  levelLabel.value
    ? 'Límites ' + levelLabel.value.toLocaleLowerCase('es')
    : 'Límites territoriales',
)
const collection = shallowRef<MapCollection>()
const layerDetails = shallowRef<MapLayer>()
const hiddenIds = shallowRef(new Set<number>())
const search = shallowRef('')
const selectedId = shallowRef<number>()
const loading = shallowRef(false)
const error = shallowRef('')
let request: AbortController | undefined

const entries = computed<BoundaryEntry[]>(() => {
  if (level.value === 'region') {
    return boundaries.value.map(({ properties }) => ({
      id: properties.region_id,
      name: properties.name,
      code: properties.code,
      color: regionColor(properties.region_id, properties.color),
    }))
  }

  const knownIds = new Set<number>()
  const result: BoundaryEntry[] = []
  for (const { properties } of collection.value?.features ?? []) {
    const id = mapFeatureId(properties, level.value)
    if (id === undefined || knownIds.has(id)) continue

    knownIds.add(id)
    const code: unknown = properties?.official_code ?? properties?.code
    result.push({
      id,
      name: typeof properties?.name === 'string' ? properties.name : 'Límite territorial',
      code: typeof code === 'string' ? code : null,
      color: mapColor(properties?.color) ?? '#A78A48',
      province:
        typeof properties?.province_name === 'string' ? properties.province_name : undefined,
      region: typeof properties?.region_name === 'string' ? properties.region_name : undefined,
    })
  }

  return result.sort((left, right) => left.name.localeCompare(right.name, 'es'))
})

const filtered = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('es')
  return entries.value.filter((entry) =>
    [entry.name, entry.code].join(' ').toLocaleLowerCase('es').includes(query),
  )
})

const selected = computed(() => entries.value.find(({ id }) => id === selectedId.value))

const visibleIds = computed(() =>
  level.value === 'region'
    ? new Set(regionalVisibleIds.value)
    : new Set(entries.value.map(({ id }) => id).filter((id) => !hiddenIds.value.has(id))),
)

async function load(): Promise<void> {
  request?.abort()
  const activeLevel = level.value
  if (!availableLevels.value.some(({ id }) => id === activeLevel)) return

  const controller = new AbortController()
  request = controller
  loading.value = true
  error.value = ''
  try {
    if (activeLevel === 'region') {
      await store.fetchBoundaries(controller.signal)
    } else {
      const layer = await boundariesApi.layer(activeLevel, controller.signal)
      if (controller.signal.aborted) return
      const geometry = layer ? await layersApi.geometry(layer.id, controller.signal) : undefined
      if (controller.signal.aborted) return
      if (layer && geometry?.version_id !== layer.current_version.id) {
        throw new Error(
          'La capa cambió mientras se cargaba. Actualiza el visor para revisar la nueva versión.',
        )
      }
      layerDetails.value = layer ?? undefined
      collection.value = geometry
      const ids = new Set(entries.value.map(({ id }) => id))
      hiddenIds.value = new Set([...hiddenIds.value].filter((id) => ids.has(id)))
    }
    if (!controller.signal.aborted && !entries.value.some(({ id }) => id === selectedId.value)) {
      selectedId.value = undefined
    }
  } catch (failure) {
    if (!controller.signal.aborted) error.value = getApiError(failure).message
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

function setVisible(id: number, visible: boolean): void {
  if (level.value === 'region') {
    store.setVisible(id, visible)
    return
  }

  const nextHidden = new Set(hiddenIds.value)
  if (visible) nextHidden.delete(id)
  else nextHidden.add(id)
  hiddenIds.value = nextHidden
}

function setAllVisible(visible: boolean): void {
  if (level.value === 'region') {
    if (visible) store.showAll()
    else store.hideAll()
    return
  }

  hiddenIds.value = new Set(visible ? [] : entries.value.map(({ id }) => id))
}

async function focusTerritory(id: number): Promise<void> {
  setVisible(id, true)
  selectedId.value = id
  await nextTick()
  regionalMap.value?.focusRegion(id)
  territorialMap.value?.focusFeature(id)
}

async function selectFromMap(id: number): Promise<void> {
  selectedId.value = id
  if (!filtered.value.some((entry) => entry.id === id)) search.value = ''
  await nextTick()
  const container = list.value
  const item = container?.querySelector<HTMLElement>(`[data-territory-id="${id}"]`)
  if (!container || !item) return

  const top = item.offsetTop
  const bottom = top + item.offsetHeight
  if (top < container.scrollTop) container.scrollTop = top
  else if (bottom > container.scrollTop + container.clientHeight) {
    container.scrollTop = bottom - container.clientHeight
  }
}

watch(
  level,
  () => {
    selectedId.value = undefined
    search.value = ''
    collection.value = undefined
    layerDetails.value = undefined
    hiddenIds.value = new Set()
    void load()
  },
  { immediate: true },
)
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <MapsPageHeader
    title="Visor territorial"
    description="Explora los límites territoriales de La Paz y elige cuáles mostrar en el mapa."
  >
    <template #actions>
      <button type="button" class="kt-btn kt-btn-outline" :disabled="loading" @click="load">
        <i
          class="ki-filled ki-arrows-circle"
          :class="{ 'motion-safe:animate-spin': loading }"
          aria-hidden="true"
        />
        {{ loading ? 'Actualizando…' : 'Actualizar' }}
      </button>
      <RouterLink
        v-if="canViewBoundaries(auth.hasPermission)"
        :to="{ name: 'maps.boundaries', query: { level } }"
        class="kt-btn kt-btn-primary"
      >
        <i class="ki-filled ki-map" aria-hidden="true" /> Gestionar delimitaciones
      </RouterLink>
    </template>
  </MapsPageHeader>
  <div class="kt-container-fixed pb-6">
    <div
      v-if="error"
      role="alert"
      class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm"
    >
      <p class="text-destructive">
        {{ error }} <span v-if="entries.length">Se conserva la última vista disponible.</span>
      </p>
      <button
        type="button"
        class="kt-btn kt-btn-sm kt-btn-outline"
        :disabled="loading"
        @click="load"
      >
        Reintentar
      </button>
    </div>
    <section
      class="overflow-hidden rounded-xl border border-input bg-background shadow-sm"
      aria-label="Explorador territorial"
    >
      <div
        class="grid min-w-0 md:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)]"
      >
        <aside
          class="flex min-w-0 flex-col border-b border-input md:border-r md:border-b-0"
          :aria-label="boundaryLabel"
        >
          <div class="flex flex-col gap-4 p-5 pb-3">
            <label
              v-if="availableLevels.length > 1"
              class="flex flex-col gap-2 text-sm font-medium"
            >
              Nivel territorial
              <select v-model="level" class="kt-select w-full">
                <option v-for="option in availableLevels" :key="option.id" :value="option.id">
                  {{ option.label }}
                </option>
              </select>
            </label>
            <h2 v-else class="text-lg font-semibold tracking-tight text-foreground">
              {{ boundaryLabel }}
            </h2>
            <label
              class="flex items-center gap-2 rounded-lg border border-input px-3 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary"
            >
              <i class="ki-filled ki-magnifier text-muted-foreground" aria-hidden="true" />
              <span class="sr-only">Buscar territorio</span>
              <input
                v-model="search"
                type="search"
                maxlength="150"
                placeholder="Buscar territorio…"
                class="h-10 w-full min-w-0 bg-transparent text-sm outline-none"
              />
            </label>
            <div class="flex flex-wrap gap-x-5 text-xs font-medium">
              <button
                type="button"
                class="min-h-9 text-primary hover:underline disabled:opacity-40"
                :disabled="!entries.length || visibleIds.size === entries.length"
                @click="setAllVisible(true)"
              >
                Mostrar todos
              </button>
              <button
                type="button"
                class="min-h-9 text-primary hover:underline disabled:opacity-40"
                :disabled="!visibleIds.size"
                @click="setAllVisible(false)"
              >
                Ocultar todos
              </button>
            </div>
          </div>
          <p
            v-if="loading && !entries.length"
            role="status"
            class="px-5 py-8 text-sm text-muted-foreground"
          >
            Cargando límites territoriales…
          </p>
          <p
            v-else-if="!entries.length && !error"
            role="status"
            class="px-5 py-8 text-sm text-muted-foreground"
          >
            Aún no hay límites registrados para este nivel.
          </p>
          <p
            v-else-if="entries.length && !filtered.length"
            role="status"
            class="px-5 py-8 text-sm text-muted-foreground"
          >
            No hay territorios que coincidan con la búsqueda.
          </p>
          <ul
            v-else-if="filtered.length"
            ref="list"
            class="relative max-h-64 overflow-y-auto px-3 pb-3 md:max-h-[520px]"
          >
            <li
              v-for="entry in filtered"
              :key="entry.id"
              :data-territory-id="entry.id"
              class="flex items-center gap-2 border-b border-input/70 px-2 py-2 last:border-0"
              :class="{ 'rounded-lg bg-secondary': selectedId === entry.id }"
            >
              <label class="flex size-9 shrink-0 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  class="kt-checkbox"
                  :checked="visibleIds.has(entry.id)"
                  :aria-label="'Mostrar ' + entry.name"
                  @change="setVisible(entry.id, ($event.target as HTMLInputElement).checked)"
                />
              </label>
              <span
                class="size-3 shrink-0 rounded-full border border-input"
                :style="{ backgroundColor: entry.color }"
                aria-hidden="true"
              />
              <button
                type="button"
                class="flex min-h-9 min-w-0 flex-1 items-center justify-between gap-2 rounded text-start text-sm font-medium text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                :aria-label="'Centrar ' + entry.name"
                :aria-pressed="selectedId === entry.id"
                @click="focusTerritory(entry.id)"
              >
                <span class="break-words">{{ entry.name }}</span>
                <i class="ki-filled ki-geolocation shrink-0" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </aside>
        <RegionalMap
          v-if="level === 'region'"
          ref="regionalMap"
          :boundaries="boundaries"
          :visible-ids="regionalVisibleIds"
          :selected-id="selectedId"
          @select="selectFromMap"
        />
        <MapPreview
          v-else-if="entries.length && collection"
          :key="level"
          ref="territorialMap"
          :collection="collection"
          :identity="level"
          :label="boundaryLabel"
          :selected-id="selectedId"
          :visible-ids="visibleIds"
          @select="selectFromMap"
        />
        <div v-else class="min-h-64 bg-secondary" />
      </div>
      <footer class="grid min-w-0 gap-4 border-t border-input px-5 py-4 lg:grid-cols-2">
        <div class="space-y-2">
          <p role="status" class="text-sm font-medium text-foreground">
            {{ visibleIds.size }} de {{ entries.length }} límites visibles
          </p>
          <template v-if="layerDetails">
            <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span>Versión administrativa {{ layerDetails.current_version.number }}</span>
              <MapPublicationBadge :status="layerDetails.publication_status" />
              <span>{{
                layerDetails.published_version
                  ? 'Versión publicada ' + layerDetails.published_version.number
                  : 'Sin versión publicada'
              }}</span>
            </p>
          </template>
          <p v-else-if="level === 'region'" class="text-sm text-muted-foreground">
            Vista administrativa de límites regionales. Consulta Delimitaciones para revisar el
            estado de publicación.
          </p>
        </div>
        <section v-if="selected" aria-label="Territorio seleccionado" class="space-y-2">
          <h2 class="break-words font-medium">{{ selected.name }}</h2>
          <dl class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <div v-if="selected.province">
              <dt class="text-muted-foreground">Provincia</dt>
              <dd>{{ selected.province }}</dd>
            </div>
            <div v-if="selected.region">
              <dt class="text-muted-foreground">Región</dt>
              <dd>{{ selected.region }}</dd>
            </div>
            <div v-if="selected.code">
              <dt class="text-muted-foreground">
                {{ level === 'municipality' ? 'Código oficial' : 'Código' }}
              </dt>
              <dd>{{ selected.code }}</dd>
            </div>
            <div>
              <dt class="text-muted-foreground">Color</dt>
              <dd class="flex items-center gap-2">
                <span
                  class="size-3 rounded-full border border-input"
                  :style="{ backgroundColor: selected.color }"
                  aria-hidden="true"
                />
                {{ selected.color }}
              </dd>
            </div>
          </dl>
        </section>
      </footer>
    </section>
  </div>
</template>
