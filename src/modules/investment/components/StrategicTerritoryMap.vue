<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import MapPreview from '@/modules/maps/components/MapPreview.vue'
import { mapFeatureId } from '@/modules/maps/types/maps.types'
import { boundaryLevels } from '@/modules/maps/types/boundaries.types'
import { strategicApi } from '../api/strategic.api'
import { useInvestmentQuery } from '../composables/useInvestmentQuery'
import type {
  StrategicFilters,
  StrategicInstitutionRecord,
  StrategicMapLevel,
  StrategicTerritory,
} from '../types/strategic.types'
import type { StrategicInstitution } from '../utils/institutions'
import { formatMoney } from '../utils/money'

const props = defineProps<{
  filters: StrategicFilters
  institutions: Partial<Record<StrategicInstitution, StrategicInstitutionRecord>>
}>()
const level = defineModel<StrategicMapLevel>('level', { required: true })
const territory = defineModel<StrategicTerritory | null>('territory', { required: true })
const map = useTemplateRef<InstanceType<typeof MapPreview>>('territorialMap')
const publishedLevel = computed(() => (level.value === 'department' ? 'province' : level.value))
const geometry = useInvestmentQuery(
  (signal) => strategicApi.boundaries(publishedLevel.value, signal),
  () => publishedLevel.value,
)
const codes = ['GADLP', 'ABC'] as const
const selectedInstitution = ref<StrategicInstitution>('GADLP')
const distributionInstitution = computed(
  () =>
    props.institutions[selectedInstitution.value] ??
    props.institutions.GADLP ??
    props.institutions.ABC,
)
const page = ref(1)
watch(
  [publishedLevel, () => props.filters, distributionInstitution],
  () => {
    page.value = 1
  },
  { flush: 'sync' },
)
const distributions = useInvestmentQuery(
  (signal) =>
    strategicApi.territories(
      publishedLevel.value,
      {
        ...props.filters,
        institution_id: distributionInstitution.value?.id,
        page: page.value,
        per_page: 10,
      },
      signal,
    ),
  () => [publishedLevel.value, props.filters, distributionInstitution.value?.id, page.value],
  () => distributionInstitution.value !== undefined,
)
const items = computed(() => {
  const territories = new Map<number, StrategicTerritory>()
  for (const feature of geometry.data.value?.features ?? []) {
    const properties = feature.properties
    const id = mapFeatureId(properties, publishedLevel.value)
    if (id !== undefined && typeof properties?.name === 'string') {
      territories.set(id, { id, name: properties.name, level: publishedLevel.value })
    }
  }
  return [...territories.values()].sort((a, b) => a.name.localeCompare(b.name, 'es-BO'))
})
const selectedId = computed(() =>
  territory.value?.level === publishedLevel.value ? territory.value.id : null,
)
function changeLevel() {
  territory.value = null
}
async function select(id: number | null) {
  const item = items.value.find((item) => item.id === id)
  territory.value = item ?? null
  if (!item) {
    map.value?.fitBoundary()
    return
  }
  level.value = item.level
  await nextTick()
  map.value?.focusFeature(item.id)
}
</script>

<template>
  <section
    id="mapa-inversion"
    class="kt-card min-w-0 scroll-mt-16"
    aria-labelledby="strategic-map-title"
  >
    <header class="kt-card-header flex-wrap gap-3">
      <h2 id="strategic-map-title" class="kt-card-title">Mapa de inversión territorial</h2>
      <a href="#indicadores-inversion" class="kt-btn kt-btn-sm kt-btn-outline">Ver indicadores</a>
    </header>
    <div class="kt-card-content space-y-4">
      <div class="grid min-w-0 items-start gap-3 sm:grid-cols-2">
        <div class="grid min-w-0 gap-1.5 text-sm font-medium text-mono">
          <label for="strategic-map-level">Nivel del mapa</label>
          <select id="strategic-map-level" v-model="level" class="kt-select" @change="changeLevel">
            <option value="department">Departamento</option>
            <option v-for="item in boundaryLevels" :key="item.id" :value="item.id">
              {{ item.label }}
            </option>
          </select>
        </div>
        <div class="grid min-w-0 gap-1.5 text-sm font-medium text-mono">
          <label for="strategic-map-territory">Territorio de consulta</label>
          <select
            id="strategic-map-territory"
            class="kt-select"
            :value="selectedId ?? ''"
            :disabled="!items.length || geometry.loading.value"
            @change="select(Number(($event.target as HTMLSelectElement).value) || null)"
          >
            <option value="">Todo el departamento</option>
            <option
              v-if="selectedId && territory && !items.some(({ id }) => id === selectedId)"
              :value="selectedId"
            >
              {{ territory.name }}
            </option>
            <option v-for="item in items" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </div>
      </div>
      <p v-if="geometry.loading.value" role="status" class="text-sm text-muted-foreground">
        Cargando límites publicados…
      </p>
      <div
        v-else-if="geometry.error.value"
        role="alert"
        class="flex flex-wrap items-center gap-2 text-sm text-destructive"
      >
        <p>{{ geometry.error.value.message }}</p>
        <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="geometry.reload">
          Reintentar mapa
        </button>
      </div>
      <MapPreview
        v-else-if="items.length && geometry.data.value"
        ref="territorialMap"
        :collection="geometry.data.value"
        :identity="publishedLevel"
        :selected-id="selectedId"
        label="Límites territoriales publicados"
        @select="select"
      />
      <p
        v-else
        role="status"
        class="rounded-lg border border-input bg-secondary/30 p-4 text-sm text-muted-foreground"
      >
        Todavía no hay geometrías publicadas para este nivel.
      </p>
      <section class="space-y-3" aria-labelledby="published-territorial-distribution">
        <div class="flex flex-wrap items-end justify-between gap-2">
          <h3 id="published-territorial-distribution" class="text-sm font-semibold text-mono">
            Distribución territorial publicada
          </h3>
          <label v-if="distributionInstitution" class="grid gap-1 text-sm text-mono">
            Institución de la distribución
            <select
              class="kt-select"
              :value="distributionInstitution.id"
              @change="
                selectedInstitution =
                  codes.find(
                    (code) =>
                      institutions[code]?.id === Number(($event.target as HTMLSelectElement).value),
                  ) ?? selectedInstitution
              "
            >
              <template v-for="code in codes" :key="code">
                <option v-if="institutions[code]" :value="institutions[code]?.id">
                  {{ code }}
                </option>
              </template>
            </select>
          </label>
        </div>
        <p v-if="distributions.loading.value" class="text-sm text-muted-foreground" role="status">
          Cargando distribución publicada…
        </p>
        <div
          v-else-if="distributions.error.value"
          class="flex flex-wrap items-center gap-2 text-sm text-destructive"
          role="alert"
        >
          <p>{{ distributions.error.value.message }}</p>
          <button
            type="button"
            class="kt-btn kt-btn-sm kt-btn-outline"
            @click="distributions.reload"
          >
            Reintentar distribución
          </button>
        </div>
        <p
          v-else-if="!distributions.data.value?.data.length"
          class="text-sm text-muted-foreground"
          role="status"
        >
          Sin registros publicados para esta distribución.
        </p>
        <template v-else>
          <div
            class="overflow-x-auto rounded-lg border border-input"
            role="region"
            aria-label="Montos y cantidades publicados por territorio"
            tabindex="0"
          >
            <table class="kt-table min-w-[26rem]">
              <thead>
                <tr>
                  <th scope="col">Territorio</th>
                  <th scope="col">Proyectos</th>
                  <th scope="col">Costo total informado</th>
                  <th scope="col">Presupuesto informado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in distributions.data.value.data" :key="item.territory.id">
                  <th scope="row" class="px-3 py-2 text-start">
                    {{ item.territory.name ?? 'Territorio #' + item.territory.id }}
                  </th>
                  <td class="tabular-nums">{{ item.metrics.project_count }}</td>
                  <td class="whitespace-nowrap tabular-nums">
                    {{ formatMoney(item.metrics.total_cost.known_amount_bob) }}
                  </td>
                  <td class="whitespace-nowrap tabular-nums">
                    {{ formatMoney(item.metrics.annual_budget?.known_amount_bob ?? null) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <TerritoryPagination
            :meta="distributions.data.value.meta"
            label="Paginación de distribución publicada"
            @page="page = $event"
          />
          <p class="text-xs text-muted-foreground">
            Los montos completos de un mismo proyecto pueden aparecer en varios territorios
            asociados.
          </p>
        </template>
      </section>
    </div>
  </section>
</template>
