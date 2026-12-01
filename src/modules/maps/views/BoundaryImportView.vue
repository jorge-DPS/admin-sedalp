<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { getApiError } from '@/shared/api/errors'
import { useAuthStore } from '@/stores/auth'
import MunicipalitySelect from '@/modules/territory/components/MunicipalitySelect.vue'
import TerritoryCatalogSelect from '@/modules/territory/components/TerritoryCatalogSelect.vue'
import MapsPageHeader from '../components/MapsPageHeader.vue'
import BoundaryImportReview from '../components/BoundaryImportReview.vue'
import { boundariesApi } from '../api/boundaries.api'
import { canViewBoundaries } from '../permissions'
import { boundaryLevels } from '../types/boundaries.types'
import type { BoundaryMode, BoundaryPreview, BoundaryTerritory } from '../types/boundaries.types'
import type { MapLayer } from '../types/layers.types'

const auth = useAuthStore()
const route = useRoute()
const levels = computed(() =>
  boundaryLevels.filter((item) => auth.hasPermission(item.permission + '.update')),
)
const level = ref(
  levels.value.find((item) => item.id === route.query.level)?.id ?? levels.value[0]?.id ?? 'region',
)
const levelInfo = computed(() => boundaryLevels.find((item) => item.id === level.value)!)
const canReadCatalog = computed(() => auth.hasPermission(levelInfo.value.permission + '.view'))
const mode = ref<BoundaryMode>(
  route.query.mode === 'individual' && canReadCatalog.value ? 'individual' : 'complete',
)
const requestedTarget =
  typeof route.query.territory === 'string' && /^[1-9]\d*$/.test(route.query.territory)
    ? Number(route.query.territory)
    : null
const territoryId = ref<number | null>(
  mode.value === 'individual' && Number.isSafeInteger(requestedTarget) ? requestedTarget : null,
)
const file = shallowRef<File | null>(null)
const fileInput = ref<HTMLInputElement>()
const reviewHeading = ref<HTMLElement>()
const successHeading = ref<HTMLElement>()
const fileError = ref('')
const error = ref('')
const busy = ref<'preview' | 'confirm' | null>(null)
const report = shallowRef<BoundaryPreview | null>(null)
const approval = shallowRef<{ file: File; token: string; expires: number } | null>(null)
const expired = ref(false)
const stale = ref(false)
const saved = shallowRef<MapLayer | null>(null)
const nameAttribute = ref('')
const codeAttribute = ref('')
const matches = ref<Record<number, number>>({})
const isDragging = ref(false)
let request: AbortController | undefined
let expiryTimer: ReturnType<typeof setTimeout> | undefined

const discoveredLayer = shallowRef<MapLayer | null>()
const inventoryReady = ref(false)
const inventoryRevision = ref(0)
watch(
  [level, inventoryRevision],
  ([value], _, onCleanup) => {
    discoveredLayer.value = undefined
    inventoryReady.value = !auth.hasPermission('maps.view')
    if (inventoryReady.value) return
    const lookup = new AbortController()
    onCleanup(() => lookup.abort())
    void boundariesApi
      .layer(value, lookup.signal)
      .then(
        (layer) => {
          if (!lookup.signal.aborted) discoveredLayer.value = layer
        },
        () => {
          /* Laravel determina el permiso si la lista no responde. */
        },
      )
      .finally(() => {
        if (!lookup.signal.aborted) inventoryReady.value = true
      })
  },
  { immediate: true },
)

const hasImportPermission = computed(() => {
  if (!auth.hasPermission(levelInfo.value.permission + '.update')) return false
  const knownVersion = stale.value ? undefined : report.value?.expected_version_id
  if (knownVersion !== undefined)
    return auth.hasPermission(knownVersion === null ? 'maps.create' : 'maps.update')
  if (discoveredLayer.value !== undefined)
    return auth.hasPermission(discoveredLayer.value ? 'maps.update' : 'maps.create')
  return auth.hasPermission('maps.create') || auth.hasPermission('maps.update')
})
const canPreview = computed(
  () =>
    !!file.value &&
    (mode.value === 'complete' || territoryId.value !== null) &&
    inventoryReady.value &&
    hasImportPermission.value &&
    !busy.value,
)
const canConfirm = computed(
  () =>
    !!approval.value &&
    report.value?.can_confirm === true &&
    !busy.value &&
    hasImportPermission.value,
)
const backLink = computed(() =>
  canViewBoundaries(auth.hasPermission)
    ? { name: 'maps.boundaries', query: { level: level.value } }
    : { name: 'dashboard' },
)
const catalog = shallowRef<BoundaryTerritory[]>([])
const catalogError = ref('')
const catalogLoading = ref(false)
const catalogRetry = ref(0)

watch(
  [
    level,
    canReadCatalog,
    () =>
      report.value?.territories.some(
        (item) =>
          item.status === 'ambiguous' || item.status === 'unmatched' || item.status === 'manual',
      ),
    catalogRetry,
  ],
  async ([activeLevel, readable, needsCatalog], _, onCleanup) => {
    catalog.value = []
    catalogError.value = ''
    catalogLoading.value = false
    if (!readable || !needsCatalog) return
    const lookup = new AbortController()
    onCleanup(() => lookup.abort())
    catalogLoading.value = true
    try {
      const rows: BoundaryTerritory[] = []
      let page = 1
      let last = 1
      do {
        const result = await boundariesApi.catalog(
          activeLevel,
          { page, per_page: 100 },
          lookup.signal,
        )
        rows.push(...result.data)
        last = result.meta.last_page
      } while (++page <= last && !lookup.signal.aborted)
      if (!lookup.signal.aborted) catalog.value = rows
    } catch (failure) {
      if (!lookup.signal.aborted) catalogError.value = getApiError(failure).message
    } finally {
      if (!lookup.signal.aborted) catalogLoading.value = false
    }
  },
)

function dropApproval(): void {
  clearTimeout(expiryTimer)
  approval.value = null
}
function invalidateReview(): void {
  dropApproval()
  expired.value = false
  if (busy.value === 'preview') {
    request?.abort()
    request = undefined
    busy.value = null
  }
  stale.value = !!report.value
  error.value = ''
}
function clearReview(): void {
  report.value = null
  saved.value = null
  nameAttribute.value = ''
  codeAttribute.value = ''
  matches.value = {}
  invalidateReview()
}
watch(
  level,
  () => {
    territoryId.value = null
    if (!canReadCatalog.value) mode.value = 'complete'
  },
  { flush: 'sync' },
)
watch(
  mode,
  () => {
    territoryId.value = null
  },
  { flush: 'sync' },
)
watch([file, level, mode, territoryId], clearReview, { flush: 'sync' })
watch([nameAttribute, codeAttribute, matches], invalidateReview, { flush: 'sync' })

function chooseFile(files: FileList | null): void {
  if (busy.value === 'confirm') return
  const next = files?.[0] ?? null
  fileError.value = ''
  if (files && files.length > 1) fileError.value = 'Selecciona un solo archivo.'
  else if (next && !/\.(zip|geojson|json)$/i.test(next.name))
    fileError.value = 'Selecciona un archivo .zip, .geojson o .json.'
  else if (next && next.size === 0) fileError.value = 'El archivo está vacío.'
  else if (next && next.size > 10240 * 1024)
    fileError.value = 'El archivo supera el máximo de 10.240 KB.'
  if (fileInput.value) fileInput.value.value = ''
  file.value = fileError.value ? null : next
}
function receiveDrop(event: DragEvent): void {
  isDragging.value = false
  chooseFile(event.dataTransfer?.files ?? null)
}
function updateMatch(position: number, id: number | null): void {
  const updated = { ...matches.value }
  if (id === null) delete updated[position]
  else updated[position] = id
  matches.value = updated
}
function describeError(failure: unknown): string {
  const result = getApiError(failure)
  if (result.status === 403 || result.status === 404 || result.status === 409) {
    inventoryRevision.value++
  }
  switch (result.status) {
    case 401:
      return 'Tu sesión venció. Inicia sesión para revisar el archivo nuevamente.'
    case 403:
      return 'Laravel rechazó la operación. Verifica tus permisos del nivel y de la capa.'
    case 404:
      return 'El territorio o la capa ya no está disponible. Revisa la selección.'
    case 409:
      return 'Cambió la versión o el catálogo. Valida el archivo nuevamente antes de confirmar.'
    case 422:
      return Object.values(result.errors).flat().join(' ') || result.message
    case 429:
      return 'Hay demasiadas solicitudes. Espera un momento y vuelve a intentarlo.'
    case 503:
      return 'El servicio de cartografía no está disponible temporalmente.'
    default:
      return result.status === null
        ? 'No se completó la conexión. Revisa la red e inténtalo nuevamente.'
        : result.message
  }
}
async function inspect(): Promise<void> {
  const selectedFile = file.value
  if (!selectedFile || !canPreview.value) return
  invalidateReview()
  saved.value = null
  const pending = new AbortController()
  request = pending
  busy.value = 'preview'
  const firstReview = !report.value
  try {
    const result = await boundariesApi.preview(
      {
        file: selectedFile,
        level: level.value,
        mode: mode.value,
        territoryId: territoryId.value,
        nameAttribute: nameAttribute.value,
        codeAttribute: codeAttribute.value,
        matches: { ...matches.value },
      },
      pending.signal,
    )
    if (pending !== request || pending.signal.aborted) return
    report.value = { ...result, token: null }
    stale.value = false
    if (result.can_confirm && result.token) {
      const ttl = 20 * 60 * 1000
      approval.value = { file: selectedFile, token: result.token, expires: Date.now() + ttl }
      expiryTimer = setTimeout(() => {
        dropApproval()
        expired.value = true
      }, ttl)
    }
    if (firstReview) {
      await nextTick()
      reviewHeading.value?.focus()
    }
  } catch (failure) {
    if (pending === request && !pending.signal.aborted) error.value = describeError(failure)
  } finally {
    if (pending === request) {
      request = undefined
      busy.value = null
    }
  }
}

async function confirm(): Promise<void> {
  const latest = approval.value
  if (!canConfirm.value || !latest || latest.file !== file.value) return
  if (Date.now() >= latest.expires) {
    dropApproval()
    expired.value = true
    return
  }
  error.value = ''
  busy.value = 'confirm'
  const pending = new AbortController()
  request = pending
  dropApproval()
  try {
    const layer = await boundariesApi.confirm(latest.file, latest.token, pending.signal)
    if (pending !== request || pending.signal.aborted) return
    file.value = null
    saved.value = layer
    discoveredLayer.value = layer
    await nextTick()
    successHeading.value?.focus()
  } catch (failure) {
    if (pending !== request || pending.signal.aborted) return
    stale.value = true
    error.value = describeError(failure)
  } finally {
    if (pending === request) {
      request = undefined
      busy.value = null
    }
  }
}

onBeforeRouteLeave((to) => {
  if (busy.value === 'confirm' && to.name !== 'login') {
    error.value = 'Espera a que termine la confirmación antes de salir.'
    return false
  }
})
onBeforeUnmount(() => {
  request?.abort()
  request = undefined
  dropApproval()
})
</script>

<template>
  <MapsPageHeader
    title="Importar delimitaciones"
    description="Carga un archivo, revisa sus correspondencias con el catálogo y guarda una versión para revisión."
  >
    <template #actions>
      <RouterLink :to="backLink" class="kt-btn kt-btn-outline">
        <i class="ki-filled ki-arrow-left" aria-hidden="true" /> Volver
      </RouterLink>
    </template>
  </MapsPageHeader>

  <div class="kt-container-fixed flex min-w-0 flex-col gap-5 pb-8">
    <section v-if="saved" class="rounded-xl border border-input bg-background p-4 sm:p-6">
      <h2 ref="successHeading" tabindex="-1" class="font-semibold text-foreground">
        Versión {{ saved.current_version.number }} creada para revisión
      </h2>
      <p role="status" class="mt-1 text-sm text-muted-foreground">
        {{ saved.current_version.source_filename }} · Publicación sin cambios.
      </p>
      <RouterLink
        v-if="canViewBoundaries(auth.hasPermission) && canReadCatalog"
        :to="backLink"
        class="kt-btn kt-btn-outline mt-4"
      >
        Revisar delimitaciones
      </RouterLink>
    </section>

    <form class="rounded-xl border border-input bg-background p-4 sm:p-6" @submit.prevent="inspect">
      <fieldset :disabled="busy === 'confirm'" class="min-w-0 space-y-4">
        <legend class="text-base font-semibold text-foreground">Configuración y archivo</legend>
        <div class="mt-2 grid min-w-0 gap-4 sm:grid-cols-2">
          <label class="grid gap-2 text-sm font-medium">
            Nivel territorial
            <select v-model="level" class="kt-select">
              <option v-for="item in levels" :key="item.id" :value="item.id">
                {{ item.label }}
              </option>
            </select>
          </label>
          <label class="grid gap-2 text-sm font-medium">
            Modalidad
            <select v-model="mode" class="kt-select" aria-describedby="boundary-mode-help">
              <option value="complete">Archivo completo</option>
              <option value="individual" :disabled="!canReadCatalog">Archivo individual</option>
            </select>
          </label>
        </div>
        <p id="boundary-mode-help" class="text-sm text-muted-foreground">
          {{
            !canReadCatalog
              ? 'El archivo individual requiere permiso para consultar el catálogo del nivel.'
              : mode === 'complete'
                ? 'El archivo debe incluir una geometría por cada territorio del catálogo.'
                : 'Se actualizará únicamente la geometría del territorio seleccionado.'
          }}
        </p>
        <div v-if="mode === 'individual'" class="max-w-xl">
          <MunicipalitySelect
            v-if="level === 'municipality'"
            id="boundary-territory"
            v-model="territoryId"
          />
          <TerritoryCatalogSelect
            v-else
            id="boundary-territory"
            v-model="territoryId"
            :kind="level === 'region' ? 'regions' : 'provinces'"
          />
        </div>

        <div
          class="rounded-lg border border-dashed border-input p-4 sm:p-5"
          :class="{ 'border-primary bg-primary/5': isDragging }"
          @dragover.prevent="isDragging = busy !== 'confirm'"
          @dragleave.self="isDragging = false"
          @drop.prevent="receiveDrop"
        >
          <p id="boundary-file-title" class="text-sm font-medium">Archivo cartográfico</p>
          <p id="boundary-file-help" class="mt-1 text-sm leading-6 text-muted-foreground">
            Arrastra un ZIP, GeoJSON o JSON aquí. Máximo 10.240 KB. El ZIP debe contener una sola
            capa con .shp, .shx, .dbf, .prj y .cpg si existe.
          </p>
          <div class="mt-3">
            <input
              id="boundary-file"
              ref="fileInput"
              type="file"
              accept=".zip,.geojson,.json"
              aria-labelledby="boundary-file-title boundary-file-picker"
              :aria-invalid="Boolean(fileError)"
              :aria-describedby="
                fileError
                  ? 'boundary-file-help boundary-file-error'
                  : file
                    ? 'boundary-file-help boundary-selected-file'
                    : 'boundary-file-help'
              "
              class="peer sr-only"
              @change="chooseFile(($event.target as HTMLInputElement).files)"
            />
            <label
              id="boundary-file-picker"
              for="boundary-file"
              class="kt-btn kt-btn-outline cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-disabled:cursor-default peer-disabled:opacity-50"
              >{{ file ? 'Reemplazar archivo' : 'Elegir archivo' }}</label
            >
          </div>
          <div v-if="file" class="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <p id="boundary-selected-file" class="min-w-0 break-all">
              <strong>{{ file.name }}</strong>
              <span class="ms-2 text-muted-foreground"
                >{{
                  (file.size / 1024).toLocaleString('es-BO', { maximumFractionDigits: 1 })
                }}
                KB</span
              >
            </p>
            <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="chooseFile(null)">
              Retirar archivo
            </button>
          </div>
          <p
            v-if="fileError"
            id="boundary-file-error"
            role="alert"
            class="mt-2 text-sm text-destructive"
          >
            {{ fileError }}
          </p>
        </div>
      </fieldset>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" class="kt-btn kt-btn-primary" :disabled="!canPreview">
          {{ report ? 'Volver a validar' : 'Validar y previsualizar' }}
        </button>
        <p v-if="!inventoryReady" role="status" class="text-sm text-muted-foreground">
          Consultando la capa del nivel…
        </p>
        <p v-else-if="!hasImportPermission" role="status" class="text-sm text-muted-foreground">
          Se requiere permiso para
          {{ discoveredLayer || report?.expected_version_id != null ? 'actualizar' : 'crear' }} la
          capa de este nivel.
        </p>
        <p v-else-if="busy === 'preview'" role="status" class="text-sm text-muted-foreground">
          Laravel está validando el archivo…
        </p>
        <button
          v-if="inventoryReady && !hasImportPermission && auth.hasPermission('maps.view')"
          type="button"
          class="kt-btn kt-btn-sm kt-btn-outline"
          @click="inventoryRevision++"
        >
          Actualizar estado de la capa
        </button>
      </div>
    </form>

    <p
      v-if="error"
      role="alert"
      class="rounded-lg border border-destructive/35 p-4 text-sm text-destructive"
    >
      {{ error }}
    </p>
    <section
      v-if="report"
      aria-labelledby="boundary-review-heading"
      class="flex min-w-0 flex-col gap-4"
    >
      <header class="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="boundary-review-heading"
          ref="reviewHeading"
          tabindex="-1"
          class="text-lg font-semibold"
        >
          Vista previa y correspondencias
        </h2>
        <p v-if="stale || expired" role="status" class="text-sm text-muted-foreground">
          {{
            expired
              ? 'La revisión venció. Vuelve a validar el archivo.'
              : 'La revisión requiere una nueva validación.'
          }}
        </p>
        <p v-else role="status" class="text-sm text-muted-foreground">
          {{
            report.can_confirm
              ? 'Informe listo para confirmar.'
              : 'Hay incidencias que impiden confirmar.'
          }}
        </p>
      </header>

      <BoundaryImportReview
        v-model:name-attribute="nameAttribute"
        v-model:code-attribute="codeAttribute"
        :report="report"
        :catalog="catalog"
        :catalog-loading="catalogLoading"
        :catalog-error="catalogError"
        :can-read-catalog="canReadCatalog"
        :matches="matches"
        :disabled="busy === 'confirm'"
        @match="updateMatch"
        @retry-catalog="catalogRetry++"
      />

      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-input bg-background p-4 sm:p-5"
      >
        <p class="max-w-xl text-sm leading-6 text-muted-foreground">
          La confirmación guarda una versión administrativa. La revisión válida dura 20 minutos.
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="kt-btn kt-btn-outline"
            :disabled="!canPreview"
            @click="inspect"
          >
            Volver a validar
          </button>
          <button
            type="button"
            class="kt-btn kt-btn-primary"
            :disabled="!canConfirm"
            @click="confirm"
          >
            Confirmar importación
          </button>
        </div>
        <p v-if="busy === 'confirm'" role="status" class="w-full text-sm text-muted-foreground">
          Guardando la versión…
        </p>
      </div>
    </section>
  </div>
</template>
