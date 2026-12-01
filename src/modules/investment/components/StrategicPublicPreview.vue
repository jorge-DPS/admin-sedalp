<script setup lang="ts">
import { computed, ref } from 'vue'
import StrategicPortfolio from './StrategicPortfolio.vue'
import StrategicTerritoryMap from './StrategicTerritoryMap.vue'
import StrategicConsultation from './StrategicConsultation.vue'
import { strategicApi } from '../api/strategic.api'
import { useInvestmentQuery } from '../composables/useInvestmentQuery'
import { strategicInstitution, type StrategicInstitution } from '../utils/institutions'
import type {
  StrategicFilters,
  StrategicInstitutionRecord,
  StrategicMapLevel,
  StrategicTerritory,
} from '../types/strategic.types'

const initialFiscalYear = 2027
const yearInput = ref(initialFiscalYear)
const fiscalYear = ref(initialFiscalYear)
const mapLevel = ref<StrategicMapLevel>('department')
const territory = ref<StrategicTerritory | null>(null)
const scope = computed(() => territory.value?.name ?? 'Departamento de La Paz')
const filters = computed<StrategicFilters>(() => ({
  fiscal_year: fiscalYear.value,
  ...(territory.value ? { [territory.value.level + '_id']: territory.value.id } : {}),
}))
const institutions = useInvestmentQuery(strategicApi.institutions, () => 'published-institutions')
const institutionRecords = computed(() => {
  const entries = institutions.data.value ?? []
  const result: Partial<Record<StrategicInstitution, StrategicInstitutionRecord>> = {}
  for (const code of ['GADLP', 'ABC'] as const) {
    const entry =
      entries.find((item) => item.code?.trim().toUpperCase() === code) ??
      entries.find((item) => strategicInstitution(item) === code)
    if (entry) result[code] = entry
  }
  return result
})
function portfolioFor(code: StrategicInstitution) {
  const id = computed(() => institutionRecords.value[code]?.id)
  return useInvestmentQuery(
    async (signal) => {
      const params = { ...filters.value, institution_id: id.value }
      const [summary, distributions] = await Promise.all([
        strategicApi.dashboard(params, signal),
        strategicApi.distributions(params, signal),
      ])
      return { summary, distributions }
    },
    () => [filters.value, id.value],
    () => id.value !== undefined,
  )
}
const gadlp = portfolioFor('GADLP')
const abc = portfolioFor('ABC')
const portfolio = computed(() => ({ GADLP: gadlp.data.value, ABC: abc.data.value }))
const loading = computed(
  () => institutions.loading.value || gadlp.loading.value || abc.loading.value,
)
const failures = computed(() =>
  [
    { label: 'Instituciones', error: institutions.error.value, retry: institutions.reload },
    { label: 'GADLP', error: gadlp.error.value, retry: gadlp.reload },
    { label: 'ABC', error: abc.error.value, retry: abc.reload },
  ].filter(({ error }) => error),
)
function selectTerritory(value: StrategicTerritory) {
  mapLevel.value = value.level
  territory.value = value
}
function applyYear() {
  if (Number.isInteger(yearInput.value) && yearInput.value >= 1900 && yearInput.value <= 2100)
    fiscalYear.value = yearInput.value
}
</script>

<template>
  <div
    id="indicadores-inversion"
    class="flex scroll-mt-16 flex-wrap items-end justify-between gap-3 rounded-xl border border-input bg-background px-4 py-3"
  >
    <div>
      <h2 class="text-sm font-semibold text-mono">Cartera publicada</h2>
      <p class="mt-0.5 break-words text-sm text-muted-foreground" role="status">{{ scope }}</p>
    </div>
    <div class="flex flex-wrap items-end gap-2">
      <form class="flex flex-wrap items-end gap-2" @submit.prevent="applyYear">
        <label class="grid gap-1 text-xs font-medium text-mono">
          Gestión presupuestaria
          <input
            v-model.number="yearInput"
            name="fiscal_year"
            type="number"
            min="1900"
            max="2100"
            required
            class="kt-input w-33 tabular-nums"
          />
        </label>
        <button type="submit" class="kt-btn kt-btn-outline">Aplicar gestión</button>
      </form>
      <a href="#mapa-inversion" class="kt-btn kt-btn-outline">
        <i class="ki-filled ki-geolocation" aria-hidden="true" /> Elegir territorio
      </a>
    </div>
  </div>
  <div
    v-for="item in failures"
    :key="item.label"
    role="alert"
    class="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 p-3 text-sm text-destructive"
  >
    <span>{{ item.label }} · {{ item.error?.message }}</span>
    <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="item.retry">
      Reintentar
    </button>
  </div>
  <div v-if="loading" class="space-y-2" role="status">
    <p class="text-sm text-muted-foreground">Cargando indicadores publicados…</p>
    <div
      v-for="row in 2"
      :key="row"
      class="h-20 rounded-xl bg-secondary motion-safe:animate-pulse"
      aria-hidden="true"
    />
  </div>
  <StrategicPortfolio
    v-else
    :data="portfolio"
    :fiscal-year="fiscalYear"
    :unavailable="Boolean(failures.length)"
  />
  <StrategicTerritoryMap
    v-model:level="mapLevel"
    v-model:territory="territory"
    :institutions="institutionRecords"
    :filters="filters"
  />
  <StrategicConsultation
    :institutions="institutionRecords"
    :filters="filters"
    :scope="scope"
    @territory="selectTerritory"
  />
</template>
