<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import { getApiError } from '@/shared/api/errors'
import type { PaginatedResponse } from '@/shared/api/types'
import { useAuthStore } from '@/stores/auth'
import { boundariesApi } from '../api/boundaries.api'
import { layersApi } from '../api/layers.api'
import BoundaryColorDialog from '../components/BoundaryColorDialog.vue'
import MapPreview from '../components/MapPreview.vue'
import MapPublicationBadge from '../components/MapPublicationBadge.vue'
import MapPublicationModal from '../components/MapPublicationModal.vue'
import MapsPageHeader from '../components/MapsPageHeader.vue'
import { boundaryLevels } from '../types/boundaries.types'
import type { BoundaryTerritory } from '../types/boundaries.types'
import type { MapCollection, MapLayer, MapVersion } from '../types/layers.types'
import { mapFeatureId } from '../types/maps.types'

const route = useRoute()
const auth = useAuthStore()
const levels = computed(() =>
  boundaryLevels.filter(({ permission }) => auth.hasPermission(permission + '.view')),
)
const level = computed(
  () => levels.value.find(({ id }) => id === route.query.level) ?? levels.value[0],
)
const layer = shallowRef<MapLayer>()
const geometry = shallowRef<MapCollection>()
const history = shallowRef<PaginatedResponse<MapVersion>>()
const catalog = shallowRef<PaginatedResponse<BoundaryTerritory>>()
const map = ref<InstanceType<typeof MapPreview>>()
const mapSection = ref<HTMLElement>()
const search = ref('')
const appliedSearch = ref('')
const selectedId = ref<number>()
const colors = shallowRef<Record<number, string>>({})
const editingColor = shallowRef<BoundaryTerritory>()
const publication = ref<'publish' | 'withdraw'>()
const notice = ref('')
const publicationError = ref('')
const listPage = ref(1)
const historyPage = ref(1)
const listLoading = ref(false)
const layerLoading = ref(false)
const layerReady = ref(false)
const historyLoading = ref(false)
const listError = ref('')
const layerError = ref('')
const historyError = ref('')
let listRequest: AbortController | undefined
let layerRequest: AbortController | undefined
let historyRequest: AbortController | undefined

const canEditColor = computed(
  () => !!level.value && auth.hasPermission(level.value.permission + '.update'),
)
const canImport = computed(
  () =>
    canEditColor.value &&
    layerReady.value &&
    auth.hasPermission(layer.value ? 'maps.update' : 'maps.create'),
)
const featureNames = computed(() => {
  const names = new Map<number, string>()
  if (!level.value) return names
  for (const feature of geometry.value?.features ?? []) {
    const id = mapFeatureId(feature.properties, level.value.id)
    const name = feature.properties?.name
    if (id !== undefined) names.set(id, typeof name === 'string' ? name : 'Territorio ' + id)
  }
  return names
})
const selectedName = computed(() =>
  selectedId.value === undefined ? undefined : featureNames.value.get(selectedId.value),
)
const versionDate = new Intl.DateTimeFormat('es-BO', { dateStyle: 'medium' })

async function loadCatalog(page = 1): Promise<void> {
  if (!level.value) return
  listRequest?.abort()
  const request = new AbortController()
  listRequest = request
  listPage.value = page
  listLoading.value = true
  listError.value = ''
  try {
    const data = await boundariesApi.catalog(
      level.value.id,
      { page, per_page: 10, search: appliedSearch.value },
      request.signal,
    )
    if (!request.signal.aborted) catalog.value = data
  } catch (failure) {
    if (!request.signal.aborted) listError.value = getApiError(failure).message
  } finally {
    if (!request.signal.aborted) listLoading.value = false
  }
}

function submitSearch(): void {
  appliedSearch.value = search.value.trim()
  void loadCatalog()
}

async function loadHistory(page = 1): Promise<void> {
  if (!layer.value) return
  historyRequest?.abort()
  const request = new AbortController()
  historyRequest = request
  historyPage.value = page
  historyLoading.value = true
  historyError.value = ''
  try {
    const data = await layersApi.versions(layer.value.id, page, request.signal)
    if (!request.signal.aborted) history.value = data
  } catch (failure) {
    if (!request.signal.aborted) historyError.value = getApiError(failure).message
  } finally {
    if (!request.signal.aborted) historyLoading.value = false
  }
}

async function loadLayer(): Promise<void> {
  if (!level.value) return
  layerRequest?.abort()
  historyRequest?.abort()
  const request = new AbortController()
  layerRequest = request
  layerLoading.value = true
  layerReady.value = false
  layerError.value = ''
  layer.value = undefined
  geometry.value = undefined
  history.value = undefined
  historyError.value = ''
  historyLoading.value = false
  try {
    const current = await boundariesApi.layer(level.value.id, request.signal)
    if (request.signal.aborted) return
    layerReady.value = true
    if (!current) return
    layer.value = current
    void loadHistory()

    const collection = await layersApi.geometry(current.id, request.signal)
    if (request.signal.aborted) return
    if (collection.version_id !== current.current_version.id) {
      layerError.value = 'La versión cambió durante la carga. Actualiza el mapa para revisarla.'
      return
    }
    colors.value = {}
    geometry.value = collection
  } catch (failure) {
    if (!request.signal.aborted) layerError.value = getApiError(failure).message
  } finally {
    if (!request.signal.aborted) layerLoading.value = false
  }
}

async function selectOnMap(id: number): Promise<void> {
  selectedId.value = id
  await nextTick()
  map.value?.focusFeature(id)
  mapSection.value?.scrollIntoView({ block: 'start' })
  mapSection.value?.focus({ preventScroll: true })
}

function colorSaved(territory: BoundaryTerritory): void {
  editingColor.value = undefined
  if (catalog.value) {
    catalog.value = {
      ...catalog.value,
      data: catalog.value.data.map((row) =>
        row.id === territory.id ? { ...row, ...territory } : row,
      ),
    }
  }
  if (territory.color) colors.value = { ...colors.value, [territory.id]: territory.color }
  notice.value = 'Color actualizado para ' + territory.name + '.'
}

function reloadPublication(): void {
  publication.value = undefined
  void loadLayer()
  void nextTick(() => mapSection.value?.focus({ preventScroll: true }))
}

function publicationSaved(updated: MapLayer): void {
  publicationError.value = ''
  notice.value = updated.published_version
    ? 'La versión ' + updated.published_version.number + ' está disponible en el portal público.'
    : 'La capa se retiró del portal público.'
  reloadPublication()
}

function publicationConflict(message: string): void {
  notice.value = ''
  publicationError.value = message
  reloadPublication()
}

watch(
  () => level.value?.id,
  () => {
    listRequest?.abort()
    layerRequest?.abort()
    historyRequest?.abort()
    catalog.value = undefined
    colors.value = {}
    selectedId.value = undefined
    editingColor.value = undefined
    publication.value = undefined
    publicationError.value = ''
    notice.value = ''
    search.value = ''
    appliedSearch.value = ''
    if (level.value) {
      void loadCatalog()
      void loadLayer()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  listRequest?.abort()
  layerRequest?.abort()
  historyRequest?.abort()
})
</script>

<template>
  <MapsPageHeader
    title="Delimitaciones"
    description="Revisa los límites regionales, provinciales y municipales y administra sus versiones."
  >
    <template #actions>
      <RouterLink :to="{ name: 'maps.index' }" class="kt-btn kt-btn-outline">
        <i class="ki-filled ki-geolocation" aria-hidden="true" /> Abrir visor
      </RouterLink>
      <RouterLink
        v-if="level && canImport"
        :to="{ name: 'maps.boundaries.import', query: { level: level.id } }"
        class="kt-btn kt-btn-primary"
      >
        <i class="ki-filled ki-file-up" aria-hidden="true" /> Importar delimitaciones
      </RouterLink>
    </template>
  </MapsPageHeader>

  <div v-if="level" class="kt-container-fixed flex flex-col gap-5 pb-6">
    <nav aria-label="Nivel de delimitación" class="flex flex-wrap gap-2">
      <RouterLink
        v-for="option in levels"
        :key="option.id"
        :to="{ name: 'maps.boundaries', query: { level: option.id } }"
        class="kt-btn"
        :class="option.id === level.id ? 'kt-btn-primary' : 'kt-btn-outline'"
        :aria-current="option.id === level.id ? 'page' : undefined"
      >
        {{ option.label }}
      </RouterLink>
    </nav>

    <p v-if="notice" role="status" class="rounded-lg border border-green-600/25 px-4 py-3 text-sm">
      <i class="ki-filled ki-check-circle me-1 text-green-600" aria-hidden="true" />
      {{ notice }}
    </p>
    <p
      v-if="publicationError"
      role="alert"
      class="rounded-lg border border-destructive/25 p-4 text-sm text-destructive"
    >
      {{ publicationError }}
    </p>

    <BoundaryColorDialog
      v-if="editingColor"
      :level="level.id"
      :territory="editingColor"
      @close="editingColor = undefined"
      @saved="colorSaved"
    />
    <MapPublicationModal
      v-if="publication && layer"
      :layer="layer"
      :withdraw="publication === 'withdraw'"
      @cancel="publication = undefined"
      @conflict="publicationConflict"
      @saved="publicationSaved"
    />

    <section
      ref="mapSection"
      tabindex="-1"
      aria-labelledby="boundary-map-title"
      class="flex min-w-0 scroll-mt-24 flex-col gap-4 rounded-xl border border-input bg-background p-4 shadow-sm sm:p-5"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 id="boundary-map-title" class="font-semibold">Mapa de delimitaciones</h2>
          <p v-if="layer" class="mt-1 text-sm text-muted-foreground">
            {{ layer.name }} · Versión actual {{ layer.current_version.number }}
          </p>
        </div>
        <div v-if="layer" class="flex flex-wrap items-center gap-2">
          <MapPublicationBadge :status="layer.publication_status" />
          <span v-if="layer.published_version" class="text-sm text-muted-foreground">
            Versión pública {{ layer.published_version.number }}
          </span>
          <template v-if="auth.hasPermission('maps.publish')">
            <button
              v-if="layer.publication_status !== 'published'"
              type="button"
              class="kt-btn kt-btn-primary"
              :disabled="!geometry"
              @click="publication = 'publish'"
            >
              Publicar versión {{ layer.current_version.number }}
            </button>
            <button
              v-if="layer.published_version"
              type="button"
              class="kt-btn kt-btn-outline"
              :disabled="!geometry"
              @click="publication = 'withdraw'"
            >
              Retirar publicación
            </button>
          </template>
        </div>
      </div>

      <p v-if="layerLoading" role="status" class="py-5 text-sm text-muted-foreground">
        Cargando delimitaciones…
      </p>
      <div
        v-else-if="layerError"
        role="alert"
        class="flex flex-wrap items-center gap-3 text-sm text-destructive"
      >
        <p>{{ layerError }}</p>
        <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="loadLayer">
          Reintentar
        </button>
      </div>
      <p v-else-if="!layer" class="text-sm text-muted-foreground">
        Aún no hay delimitaciones gestionadas para este nivel.
        <template v-if="level.id === 'region' && auth.hasPermission('regions.view')">
          Consulta los límites regionales heredados en el visor.
        </template>
      </p>
      <template v-else-if="geometry">
        <MapPreview
          ref="map"
          :collection="geometry"
          :label="layer.name"
          :identity="level.id"
          :selected-id="selectedId"
          :colors="colors"
          @select="selectedId = $event"
        />
        <p v-if="selectedName" role="status" class="text-sm text-muted-foreground">
          Territorio seleccionado en el mapa: {{ selectedName }}
        </p>
      </template>
    </section>

    <section
      aria-labelledby="boundary-catalog-title"
      class="min-w-0 overflow-hidden rounded-xl border border-input bg-background shadow-sm"
    >
      <div class="flex flex-wrap items-end justify-between gap-4 border-b border-input p-4 sm:px-5">
        <h2 id="boundary-catalog-title" class="font-semibold">Catálogo territorial</h2>
        <form
          class="flex w-full flex-wrap items-end gap-2 sm:w-auto"
          @submit.prevent="submitSearch"
        >
          <label class="min-w-40 flex-1 text-sm">
            <span class="mb-1 block font-medium">Nombre o código</span>
            <input v-model="search" type="search" class="kt-input w-full" maxlength="150" />
          </label>
          <button type="submit" class="kt-btn kt-btn-outline" :disabled="listLoading">
            Buscar
          </button>
        </form>
      </div>

      <p v-if="listLoading" role="status" class="p-4 text-sm text-muted-foreground sm:px-5">
        Cargando territorios…
      </p>
      <div
        v-else-if="listError"
        role="alert"
        class="flex flex-wrap items-center gap-3 p-4 text-sm text-destructive sm:px-5"
      >
        <p>{{ listError }}</p>
        <button
          type="button"
          class="kt-btn kt-btn-sm kt-btn-outline"
          @click="loadCatalog(listPage)"
        >
          Reintentar
        </button>
      </div>
      <p v-else-if="!catalog?.data.length" class="p-4 text-sm text-muted-foreground sm:px-5">
        {{
          appliedSearch
            ? 'No hay territorios que coincidan con la búsqueda.'
            : 'El catálogo de este nivel está vacío.'
        }}
      </p>
      <div
        v-else
        tabindex="0"
        role="region"
        aria-labelledby="boundary-catalog-title"
        class="overflow-x-auto"
      >
        <table class="kt-table text-sm">
          <caption class="sr-only">
            Territorios del nivel
            {{
              level.label.toLowerCase()
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">Territorio</th>
              <th scope="col">Código</th>
              <th scope="col">Color</th>
              <th scope="col">Geometría</th>
              <th v-if="canEditColor || canImport" scope="col">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="territory in catalog.data"
              :key="territory.id"
              :class="{ 'bg-primary/5': selectedId === territory.id }"
            >
              <th scope="row" class="min-w-32 px-4 py-3 text-start font-medium">
                {{ territory.name }}
                <span v-if="!territory.active" class="block text-xs text-muted-foreground"
                  >Inactivo</span
                >
                <span
                  v-if="territory.province || territory.region"
                  class="block text-xs text-muted-foreground"
                >
                  {{
                    [territory.province?.name, territory.region?.name].filter(Boolean).join(' · ')
                  }}
                </span>
              </th>
              <td class="whitespace-nowrap">
                {{ territory.official_code ?? territory.code ?? '—' }}
              </td>
              <td class="whitespace-nowrap">
                <span
                  v-if="territory.color"
                  class="inline-flex items-center gap-2 font-mono text-xs"
                >
                  <span
                    class="size-3 rounded-full border border-black/15"
                    :style="{ backgroundColor: territory.color }"
                    aria-hidden="true"
                  />
                  {{ territory.color }}
                </span>
                <span v-else aria-label="Sin color asignado">—</span>
              </td>
              <td class="whitespace-nowrap">
                <button
                  v-if="featureNames.has(territory.id)"
                  type="button"
                  class="kt-btn kt-btn-sm kt-btn-outline"
                  :aria-label="'Centrar ' + territory.name + ' en el mapa'"
                  @click="selectOnMap(territory.id)"
                >
                  <i class="ki-filled ki-geolocation" aria-hidden="true" /> Centrar
                </button>
                <span v-else class="text-xs text-muted-foreground">
                  {{ layerLoading ? 'Cargando…' : layerError ? 'Sin verificar' : 'Sin geometría' }}
                </span>
              </td>
              <td v-if="canEditColor || canImport">
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    v-if="canEditColor"
                    type="button"
                    class="kt-btn kt-btn-sm kt-btn-outline whitespace-nowrap"
                    :aria-label="'Editar color de ' + territory.name"
                    @click="editingColor = territory"
                  >
                    Editar color
                  </button>
                  <RouterLink
                    v-if="canImport"
                    :to="{
                      name: 'maps.boundaries.import',
                      query: { level: level.id, mode: 'individual', territory: territory.id },
                    }"
                    class="kt-btn kt-btn-sm kt-btn-ghost whitespace-nowrap"
                    :aria-label="'Importar límite de ' + territory.name"
                  >
                    Importar límite
                  </RouterLink>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="catalog?.meta.total && !listError" class="border-t border-input p-4 sm:px-5">
        <TerritoryPagination
          :meta="catalog.meta"
          :loading="listLoading"
          label="Paginación del catálogo territorial"
          @page="loadCatalog"
        />
      </div>
    </section>

    <section
      v-if="layer"
      aria-labelledby="boundary-history-title"
      class="rounded-xl border border-input bg-background p-4 shadow-sm sm:p-5"
    >
      <h2 id="boundary-history-title" class="font-semibold">Historial de versiones</h2>
      <p v-if="historyLoading" role="status" class="mt-3 text-sm text-muted-foreground">
        Cargando versiones…
      </p>
      <div
        v-else-if="historyError"
        role="alert"
        class="mt-3 flex flex-wrap items-center gap-3 text-sm text-destructive"
      >
        <p>{{ historyError }}</p>
        <button
          type="button"
          class="kt-btn kt-btn-sm kt-btn-outline"
          @click="loadHistory(historyPage)"
        >
          Reintentar
        </button>
      </div>
      <ul v-else-if="history?.data.length" class="mt-2 divide-y divide-input text-sm">
        <li
          v-for="version in history.data"
          :key="version.id"
          class="flex flex-wrap items-center gap-x-3 gap-y-1 break-words py-3"
        >
          <span class="font-medium">Versión {{ version.number }}</span>
          <span
            v-if="version.id === layer.published_version?.id"
            class="kt-badge kt-badge-success kt-badge-sm"
            >Pública</span
          >
          <span
            v-if="version.id === layer.current_version.id"
            class="kt-badge kt-badge-outline kt-badge-sm"
            >Actual</span
          >
          <span class="min-w-0 break-all text-muted-foreground">{{ version.source_filename }}</span>
          <span class="text-muted-foreground">{{ version.summary.feature_count }} elementos</span>
          <time :datetime="version.created_at" class="text-muted-foreground">{{
            versionDate.format(new Date(version.created_at))
          }}</time>
        </li>
      </ul>
      <p v-else class="mt-3 text-sm text-muted-foreground">Aún no hay versiones registradas.</p>
      <TerritoryPagination
        v-if="history && history.meta.last_page > 1 && !historyError"
        :meta="history.meta"
        :loading="historyLoading"
        label="Paginación del historial de versiones"
        class="mt-3"
        @page="loadHistory"
      />
    </section>
  </div>
  <p v-else class="kt-container-fixed text-sm text-muted-foreground">
    Tu cuenta no tiene acceso a un nivel territorial.
  </p>
</template>
