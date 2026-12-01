<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import MapPreview from './MapPreview.vue'
import { boundaryLevels } from '../types/boundaries.types'
import type {
  BoundaryMatchStatus,
  BoundaryPreview,
  BoundaryPreviewTerritory,
  BoundaryTerritory,
} from '../types/boundaries.types'
import type { MapCollection } from '../types/layers.types'

const props = defineProps<{
  report: BoundaryPreview
  catalog: BoundaryTerritory[]
  catalogLoading: boolean
  catalogError: string
  canReadCatalog: boolean
  matches: Record<number, number>
  disabled: boolean
}>()
const emit = defineEmits<{ match: [position: number, id: number | null]; retryCatalog: [] }>()
const nameAttribute = defineModel<string>('nameAttribute', { required: true })
const codeAttribute = defineModel<string>('codeAttribute', { required: true })
const selected = ref<number | null>(null)
const search = ref('')
const status = ref<BoundaryMatchStatus | ''>('')
const candidateSearch = ref('')
const map = ref<InstanceType<typeof MapPreview>>()
const statuses = {
  automatic: 'Automática',
  manual: 'Manual',
  unmatched: 'Sin correspondencia',
  ambiguous: 'Ambigua',
  conflict: 'Conflicto',
} as const
const warnings: Record<string, string> = {
  archived_code: 'Código asociado a un registro eliminado',
  unknown_code: 'Código no encontrado en el catálogo',
  name_conflict: 'Los nombres identifican territorios distintos',
  code_conflict: 'El código y la identidad territorial no coinciden',
  different_target: 'No corresponde al territorio seleccionado',
  name_differs: 'El nombre de origen difiere del nombre del catálogo',
  province_differs: 'La provincia de origen difiere del catálogo',
  region_differs: 'La región de origen difiere del catálogo',
}
const attributes = computed(() => Object.entries(props.report.attributes))
const attributesErrors = computed(() =>
  Array.isArray(props.report.issues.attributes) ? {} : props.report.issues.attributes,
)
const collection = computed<MapCollection>(() => ({
  type: 'FeatureCollection',
  features: props.report.territories.flatMap((item) =>
    item.geometry
      ? [
          {
            type: 'Feature',
            properties: {
              position: item.position,
              name: item.name ?? item.source_name ?? 'Entidad ' + item.position,
              color: item.color,
              ...(item.territory_id !== null
                ? { [props.report.level + '_id']: item.territory_id }
                : {}),
            },
            geometry: item.geometry,
          },
        ]
      : [],
  ),
}))

const catalogById = computed(() => new Map(props.catalog.map((item) => [item.id, item])))
const ambiguous = computed(
  () =>
    new Map(props.report.issues.ambiguous.map((issue) => [issue.position, issue.candidate_ids])),
)
const active = computed(() =>
  props.report.territories.find((item) => item.position === selected.value),
)
const eligible = computed(
  () => active.value?.status === 'unmatched' || active.value?.status === 'ambiguous',
)
const sourceName = (item: BoundaryPreviewTerritory) => item.source_name ?? 'Entidad sin nombre'
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es-BO')
const filtered = computed(() => {
  const key = normalize(search.value.trim())
  return props.report.territories.filter(
    (item) =>
      (!status.value || item.status === status.value) &&
      (!key ||
        normalize(
          [item.position, item.source_name, item.source_code, item.name, item.code].join(' '),
        ).includes(key)),
  )
})
function candidateLabel(item: BoundaryTerritory) {
  return [item.name, item.official_code ?? item.code, item.province?.name, item.region?.name]
    .filter(Boolean)
    .join(' · ')
}
const candidates = computed(() => {
  const row = active.value
  if (!row) return []
  const selectedId = props.matches[row.position]
  const ids =
    row.status === 'ambiguous'
      ? (ambiguous.value.get(row.position) ?? [])
      : props.report.mode === 'individual' && props.report.territory_id !== null
        ? [props.report.territory_id]
        : null
  const key = normalize(candidateSearch.value.trim())
  return props.catalog.filter(
    (item) =>
      item.id === selectedId ||
      ((!ids || ids.includes(item.id)) &&
        (props.report.mode !== 'individual' || props.report.territory_id === item.id) &&
        (!key || normalize(candidateLabel(item)).includes(key))),
  )
})

const issues = computed(() => {
  const input = props.report.issues
  const groups: { label: string; details: { text: string; position?: number }[] }[] = [
    {
      label: 'Atributos no disponibles',
      details: Object.entries(attributesErrors.value).map(([field, text]) => ({
        text: (field === 'name_attribute' ? 'Nombre' : 'Código') + ' · ' + text,
      })),
    },
    {
      label: 'Entidades sin correspondencia',
      details: input.unmatched.map(({ position }) => ({
        position,
        text: 'Selecciona un territorio compatible.',
      })),
    },
    {
      label: 'Correspondencias ambiguas',
      details: input.ambiguous.map(({ position, candidate_ids }) => ({
        position,
        text: 'Revisa los ' + candidate_ids.length + ' candidatos informados por Laravel.',
      })),
    },
    {
      label: 'Conflictos de identidad',
      details: input.conflicts.map(({ position }) => ({
        position,
        text: 'Revisa el nombre, el código y el territorio objetivo en el archivo.',
      })),
    },
    {
      label: 'Códigos de origen inválidos o repetidos',
      details: input.source_codes.map(({ code, positions, reason }) => ({
        text:
          (code ?? 'Sin código legible') +
          ' · ' +
          (reason === 'duplicate_code' ? 'código repetido' : 'formato inválido') +
          ' · posiciones ' +
          positions.join(', '),
        position: positions[0],
      })),
    },
    {
      label: 'Territorios repetidos',
      details: input.duplicates.map(({ territory_id, positions }) => ({
        text:
          (catalogById.value.get(territory_id)?.name ??
            props.report.territories.find((row) => row.territory_id === territory_id)?.name ??
            'Territorio ' + territory_id) +
          ' · posiciones ' +
          positions.join(', '),
        position: positions[0],
      })),
    },
    { label: 'Territorios faltantes', details: input.missing.map(({ name }) => ({ text: name })) },
    {
      label: 'Correspondencias manuales inválidas',
      details: input.invalid_matches.map(({ position, reason }) => ({
        position,
        text:
          reason === 'automatic_match_exists'
            ? 'Ya existe una coincidencia automática con otro territorio.'
            : reason === 'not_a_candidate'
              ? 'El territorio elegido no es un candidato válido.'
              : 'El territorio o la posición no está disponible.',
      })),
    },
    {
      label: 'Geometrías inválidas',
      details: input.invalid_geometries.map(({ position, message }) => ({
        position,
        text: message,
      })),
    },
  ]
  return groups.filter((group) => group.details.length)
})
const notes = computed(() => props.report.issues.territorial_discrepancies)
const positionFormat = new Intl.NumberFormat('es-BO')
const hasGeometry = computed(
  () => new Set(collection.value.features.map((feature) => feature.properties?.position)),
)
function select(position: number, center = false) {
  selected.value = position
  candidateSearch.value = ''
  if (!filtered.value.some((row) => row.position === position)) {
    search.value = ''
    status.value = ''
  }
  if (center) map.value?.focusFeature(position)
}
function setMatch(event: Event, position: number) {
  const value = (event.target as HTMLSelectElement).value
  emit('match', position, value ? Number(value) : null)
}
watch(
  () => props.report,
  (report) => {
    if (
      selected.value !== null &&
      !report.territories.some((item) => item.position === selected.value)
    )
      selected.value = null
  },
)
</script>

<template>
  <div class="rounded-xl border border-input bg-background px-4 py-4 sm:px-5">
    <dl class="grid min-w-0 grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 xl:grid-cols-6">
      <div>
        <dt class="text-xs text-muted-foreground">Entidades</dt>
        <dd class="text-lg font-semibold">
          {{ report.summary.feature_count }} / {{ report.summary.expected_count }}
        </dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Coincidencias automáticas</dt>
        <dd class="text-lg font-semibold">{{ report.summary.automatic_count }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Coincidencias manuales</dt>
        <dd class="text-lg font-semibold">{{ report.summary.manual_count }}</dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Posiciones</dt>
        <dd class="text-lg font-semibold">
          {{ positionFormat.format(report.summary.position_count) }}
        </dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Proyección de origen</dt>
        <dd class="break-words text-sm font-medium">
          {{
            report.summary.source_srid
              ? 'EPSG:' + report.summary.source_srid
              : report.summary.source_crs || 'No identificada'
          }}
        </dd>
      </div>
      <div>
        <dt class="text-xs text-muted-foreground">Proyección de destino</dt>
        <dd class="text-sm font-medium">EPSG:{{ report.summary.srid }}</dd>
      </div>
    </dl>
    <p
      v-if="!report.summary.individual_target_valid"
      role="alert"
      class="mt-3 text-sm text-destructive"
    >
      El archivo individual debe contener una única entidad y el territorio seleccionado debe
      existir en el catálogo.
    </p>
  </div>

  <fieldset
    class="min-w-0 rounded-xl border border-input bg-background p-4 sm:p-5"
    :disabled="disabled"
  >
    <legend class="px-1 text-sm font-semibold">Columnas del archivo</legend>
    <div class="grid min-w-0 gap-4 sm:grid-cols-2">
      <label class="grid min-w-0 gap-2 text-sm">
        Columna de nombre
        <select
          v-model="nameAttribute"
          class="kt-select min-w-0"
          :aria-invalid="Boolean(attributesErrors.name_attribute)"
          :aria-describedby="
            attributesErrors.name_attribute ? 'boundary-name-attribute-error' : undefined
          "
        >
          <option value="">
            Automática{{ report.name_attribute ? ' · ' + report.name_attribute : '' }}
          </option>
          <option v-for="[name, types] in attributes" :key="name" :value="name">
            {{ name }} · {{ types.join(', ') }}
          </option>
        </select>
        <span
          v-if="attributesErrors.name_attribute"
          id="boundary-name-attribute-error"
          class="text-destructive"
          >{{ attributesErrors.name_attribute }}</span
        >
      </label>
      <label class="grid min-w-0 gap-2 text-sm">
        Columna de código
        <select
          v-model="codeAttribute"
          class="kt-select min-w-0"
          :aria-invalid="Boolean(attributesErrors.code_attribute)"
          :aria-describedby="
            attributesErrors.code_attribute ? 'boundary-code-attribute-error' : undefined
          "
        >
          <option value="">
            Automática{{ report.code_attribute ? ' · ' + report.code_attribute : '' }}
          </option>
          <option v-for="[name, types] in attributes" :key="name" :value="name">
            {{ name }} · {{ types.join(', ') }}
          </option>
        </select>
        <span
          v-if="attributesErrors.code_attribute"
          id="boundary-code-attribute-error"
          class="text-destructive"
          >{{ attributesErrors.code_attribute }}</span
        >
      </label>
    </div>
  </fieldset>

  <div class="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
    <section
      class="min-w-0 rounded-xl border border-input bg-background p-3 sm:p-4"
      aria-label="Mapa del archivo"
    >
      <h3 class="mb-3 font-semibold">Mapa de la revisión</h3>
      <MapPreview
        v-if="collection.features.length"
        ref="map"
        :collection="collection"
        identity="position"
        label="Geometrías válidas del archivo"
        :selected-id="selected"
        @select="select($event)"
      />
      <p v-else class="p-3 text-sm text-muted-foreground">
        El informe no contiene geometrías válidas para dibujar.
      </p>
    </section>

    <section
      class="min-w-0 rounded-xl border border-input bg-background"
      aria-labelledby="boundary-review-table-title"
    >
      <div class="grid min-w-0 gap-3 border-b border-input p-4">
        <h3 id="boundary-review-table-title" class="font-semibold">Entidades del archivo</h3>
        <div class="grid min-w-0 gap-2 sm:grid-cols-2">
          <label class="grid min-w-0 gap-1 text-xs font-medium">
            Buscar entidades
            <input
              v-model="search"
              type="search"
              class="kt-input min-w-0"
              placeholder="Nombre, código o posición"
            />
          </label>
          <label class="grid min-w-0 gap-1 text-xs font-medium">
            Estado
            <select v-model="status" class="kt-select">
              <option value="">Todos</option>
              <option v-for="(label, key) in statuses" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
        </div>
        <p role="status" class="text-xs text-muted-foreground">
          {{ filtered.length }} de {{ report.territories.length }} entidades
        </p>
      </div>
      <div
        v-if="filtered.length"
        class="max-h-[24rem] min-w-0 overflow-auto"
        role="region"
        aria-label="Tabla desplazable de entidades del archivo"
        tabindex="0"
      >
        <table class="w-full min-w-[36rem] text-left text-xs">
          <caption class="sr-only">
            Correspondencias, colores e incidencias por posición original del archivo
          </caption>
          <thead class="sticky top-0 bg-muted text-foreground">
            <tr>
              <th scope="col" class="px-3 py-2">Origen</th>
              <th scope="col" class="px-3 py-2">Catálogo</th>
              <th scope="col" class="px-3 py-2">Estado</th>
              <th scope="col" class="px-3 py-2">Color</th>
              <th scope="col" class="px-3 py-2">Revisión</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-input">
            <tr
              v-for="row in filtered"
              :key="row.position"
              :class="{ 'bg-primary/8': selected === row.position }"
            >
              <th scope="row" class="max-w-44 break-words px-3 py-2 align-top font-medium">
                {{ sourceName(row) }}
                <span class="block text-muted-foreground"
                  >#{{ row.position }}{{ row.source_code ? ' · ' + row.source_code : '' }}</span
                >
              </th>
              <td class="max-w-44 break-words px-3 py-2 align-top">
                {{ row.name ?? 'Sin asignar' }}
              </td>
              <td class="px-3 py-2 align-top">
                <span :class="row.status === 'conflict' ? 'font-medium text-destructive' : ''">{{
                  statuses[row.status]
                }}</span>
                <span v-if="row.warnings.length" class="block text-muted-foreground"
                  >{{ row.warnings.length }}
                  {{ row.warnings.length === 1 ? 'observación' : 'observaciones' }}</span
                >
              </td>
              <td class="px-3 py-2 align-top">
                <span
                  v-if="row.color && /^#[\da-f]{6}$/i.test(row.color)"
                  class="inline-flex items-center gap-1"
                  ><span
                    class="size-3 rounded-sm border border-input"
                    :style="{ backgroundColor: row.color }"
                    aria-hidden="true"
                  />{{ row.color }}</span
                >
                <span v-else>Sin color</span>
              </td>
              <td class="px-3 py-2 align-top">
                <button
                  type="button"
                  class="kt-btn kt-btn-sm kt-btn-outline"
                  :aria-label="'Revisar entidad ' + row.position + ': ' + sourceName(row)"
                  :aria-pressed="selected === row.position"
                  @click="select(row.position, true)"
                >
                  Revisar
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="px-4 py-6 text-sm text-muted-foreground">
        No hay entidades que coincidan con los filtros.
      </p>

      <div
        v-if="active"
        class="grid min-w-0 gap-3 border-t border-input p-4"
        aria-labelledby="boundary-active-row"
      >
        <h4 id="boundary-active-row" class="break-words text-sm font-semibold">
          Entidad {{ active.position }} · {{ sourceName(active) }}
        </h4>
        <p class="text-sm text-muted-foreground">
          {{ statuses[active.status]
          }}{{ hasGeometry.has(active.position) ? '' : ' · Geometría no disponible' }}
        </p>
        <ul
          v-if="active.warnings.length"
          class="list-disc space-y-1 ps-5 text-sm text-muted-foreground"
        >
          <li v-for="warning in active.warnings" :key="warning">
            {{ warnings[warning] ?? warning }}
          </li>
        </ul>
        <template v-if="eligible">
          <p v-if="!canReadCatalog" class="text-sm text-muted-foreground">
            Se requiere permiso de consulta del catálogo para asociar un territorio.
          </p>
          <p v-else-if="catalogLoading" role="status" class="text-sm text-muted-foreground">
            Consultando candidatos…
          </p>
          <div v-else-if="catalogError" class="flex flex-wrap items-center gap-2">
            <p role="alert" class="text-sm text-destructive">{{ catalogError }}</p>
            <button
              type="button"
              class="kt-btn kt-btn-sm kt-btn-outline"
              @click="emit('retryCatalog')"
            >
              Reintentar catálogo
            </button>
          </div>
          <template v-else>
            <label
              v-if="active.status === 'unmatched' && report.mode === 'complete'"
              class="grid gap-1 text-sm"
            >
              Buscar en el catálogo
              <input
                v-model="candidateSearch"
                type="search"
                class="kt-input min-w-0"
                :disabled="disabled"
              />
            </label>
            <label class="grid min-w-0 gap-1 text-sm">
              Asociar territorio
              <select
                class="kt-select min-w-0"
                :value="matches[active.position] ?? ''"
                :disabled="disabled || !candidates.length"
                @change="setMatch($event, active.position)"
              >
                <option value="">
                  {{ candidates.length ? 'Selecciona una opción' : 'Sin candidatos disponibles' }}
                </option>
                <option v-for="option in candidates" :key="option.id" :value="option.id">
                  {{ candidateLabel(option) }}
                </option>
              </select>
            </label>
          </template>
        </template>
        <p v-else-if="active.status === 'conflict'" class="text-sm text-muted-foreground">
          Corrige el archivo o revisa las columnas elegidas. Los conflictos se resuelven en Laravel.
        </p>
        <button
          v-if="matches[active.position]"
          type="button"
          class="kt-btn kt-btn-sm kt-btn-outline justify-self-start"
          :disabled="disabled"
          @click="emit('match', active.position, null)"
        >
          Quitar asociación manual
        </button>
      </div>
    </section>
  </div>

  <section
    v-if="issues.length || notes.length"
    class="grid gap-3 rounded-xl border border-input bg-background p-4"
    aria-label="Incidencias del informe"
  >
    <h3 class="font-semibold">Incidencias del informe</h3>
    <details
      v-for="group in issues"
      :key="group.label"
      class="rounded-lg border border-input px-3 py-2"
    >
      <summary class="min-h-7 cursor-pointer text-sm font-medium text-destructive">
        {{ group.label }} ({{ group.details.length }}) · Bloqueante
      </summary>
      <ul class="mt-2 max-h-60 space-y-1 overflow-auto text-sm text-muted-foreground">
        <li
          v-for="(item, index) in group.details"
          :key="index"
          class="flex flex-wrap items-center gap-2 break-words"
        >
          <button
            v-if="item.position"
            type="button"
            class="kt-btn kt-btn-sm kt-btn-outline"
            @click="select(item.position, true)"
          >
            Posición {{ item.position }}
          </button>
          <span>{{ item.text }}</span>
        </li>
      </ul>
    </details>
    <details v-if="notes.length" open class="rounded-lg border border-input px-3 py-2">
      <summary class="min-h-7 cursor-pointer text-sm font-medium">
        Discrepancias territoriales ({{ notes.length }}) · Advertencia
      </summary>
      <ul class="mt-2 max-h-60 space-y-2 overflow-auto text-sm text-muted-foreground">
        <li v-for="note in notes" :key="note.position + '-' + note.level" class="break-words">
          <button
            type="button"
            class="kt-btn kt-btn-sm kt-btn-outline me-2"
            @click="select(note.position, true)"
          >
            Posición {{ note.position }}
          </button>
          {{ boundaryLevels.find((item) => item.id === note.level)?.singular }} · Origen
          {{ note.source_name }} · Catálogo {{ note.catalog_name }}
        </li>
      </ul>
    </details>
  </section>
</template>
