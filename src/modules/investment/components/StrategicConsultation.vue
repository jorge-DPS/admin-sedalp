<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import ProjectStatusBadge from './ProjectStatusBadge.vue'
import { useInvestmentQuery } from '../composables/useInvestmentQuery'
import { strategicApi } from '../api/strategic.api'
import type {
  StrategicFilters,
  StrategicInstitutionRecord,
  StrategicTerritory,
} from '../types/strategic.types'
import type { StrategicInstitution } from '../utils/institutions'
import { formatMoney } from '../utils/money'

const props = defineProps<{
  institutions: Partial<Record<StrategicInstitution, StrategicInstitutionRecord>>
  filters: StrategicFilters
  scope: string
}>()
const emit = defineEmits<{ territory: [record: StrategicTerritory] }>()
const tabs = [
  { id: 'GADLP', label: 'GADLP' },
  { id: 'ABC', label: 'ABC' },
  { id: 'municipalities', label: 'Municipios beneficiarios' },
] as const
type Tab = (typeof tabs)[number]['id']
const active = ref<Tab>('GADLP')
const page = ref(1)
const institutionId = computed(() =>
  active.value === 'municipalities' ? undefined : props.institutions[active.value]?.id,
)
const institutionKeys = ['GADLP', 'ABC'] as const
watch(
  [active, () => props.filters],
  () => {
    page.value = 1
  },
  { flush: 'sync' },
)
const projects = useInvestmentQuery(
  (signal) =>
    strategicApi.projects(
      { ...props.filters, institution_id: institutionId.value, page: page.value, per_page: 12 },
      signal,
    ),
  () => [props.filters, institutionId.value, page.value],
  () => institutionId.value !== undefined,
)
const municipalities = useInvestmentQuery(
  async (signal) => {
    const rows = await Promise.all(
      institutionKeys.map(async (code) => {
        const id = props.institutions[code]?.id
        const records = []
        if (id !== undefined) {
          let page = 1
          let last = 1
          do {
            const result = await strategicApi.territories(
              'municipality',
              { ...props.filters, institution_id: id, page, per_page: 50 },
              signal,
            )
            records.push(...result.data)
            last = result.meta.last_page
          } while (++page <= last && !signal.aborted)
        }
        return { code, records }
      }),
    )
    const result = new Map<
      number,
      { id: number; name: string | null; counts: Partial<Record<StrategicInstitution, number>> }
    >()
    for (const { code, records } of rows) {
      for (const row of records) {
        const known = result.get(row.territory.id) ?? { ...row.territory, counts: {} }
        known.counts[code] = row.metrics.project_count
        result.set(row.territory.id, known)
      }
    }
    return [...result.values()].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'es-BO'))
  },
  () => [props.filters, props.institutions],
  () =>
    active.value === 'municipalities' && institutionKeys.some((code) => props.institutions[code]),
)
function selectTab(tab: Tab) {
  active.value = tab
}
async function navigateTabs(event: KeyboardEvent) {
  const index = tabs.findIndex((tab) => tab.id === active.value)
  const destination =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? tabs.length - 1
        : event.key === 'ArrowRight'
          ? (index + 1) % tabs.length
          : event.key === 'ArrowLeft'
            ? (index - 1 + tabs.length) % tabs.length
            : index
  if (destination === index) return
  event.preventDefault()
  const next = tabs[destination]
  if (!next) return
  selectTab(next.id)
  await nextTick()
  document.getElementById('ficha-tab-' + next.id)?.focus()
}
function selectMunicipality(item: { id: number; name: string | null }) {
  if (!item.name) return
  emit('territory', { id: item.id, name: item.name, level: 'municipality' })
  selectTab(props.institutions.GADLP ? 'GADLP' : 'ABC')
  void nextTick(() => document.getElementById('ficha-tab-' + active.value)?.focus())
}
</script>

<template>
  <section class="kt-card min-w-0" aria-labelledby="strategic-consultation-title">
    <header class="kt-card-header">
      <h2 id="strategic-consultation-title" class="kt-card-title">Ficha de consulta</h2>
    </header>
    <div class="kt-card-content space-y-3">
      <p class="text-sm text-muted-foreground">Cartera publicada · {{ scope }}</p>
      <div
        role="tablist"
        aria-label="Consultas de inversión"
        class="flex flex-wrap gap-1 border-b border-input pb-2"
        @keydown="navigateTabs"
      >
        <button
          v-for="tab in tabs"
          :id="'ficha-tab-' + tab.id"
          :key="tab.id"
          type="button"
          role="tab"
          aria-controls="strategic-tab-panel"
          class="kt-btn kt-btn-sm"
          :class="active === tab.id ? 'kt-btn-primary' : 'kt-btn-ghost'"
          :tabindex="active === tab.id ? 0 : -1"
          :aria-selected="active === tab.id"
          @click="selectTab(tab.id)"
        >
          {{ tab.label }}
        </button>
      </div>
      <div
        id="strategic-tab-panel"
        role="tabpanel"
        :aria-labelledby="'ficha-tab-' + active"
        tabindex="0"
      >
        <template v-if="active === 'municipalities'">
          <p
            v-if="municipalities.loading.value"
            role="status"
            class="text-sm text-muted-foreground"
          >
            Cargando municipios beneficiarios…
          </p>
          <div
            v-else-if="municipalities.error.value"
            role="alert"
            class="space-y-2 text-sm text-destructive"
          >
            <p>{{ municipalities.error.value.message }}</p>
            <button
              type="button"
              class="kt-btn kt-btn-sm kt-btn-outline"
              @click="municipalities.reload"
            >
              Reintentar
            </button>
          </div>
          <p
            v-else-if="!municipalities.data.value?.length"
            role="status"
            class="text-sm text-muted-foreground"
          >
            Sin municipios beneficiarios en la cartera publicada de la consulta.
          </p>
          <div
            v-else
            class="max-h-96 overflow-auto rounded-lg border border-input"
            role="region"
            aria-label="Municipios y proyectos publicados"
            tabindex="0"
          >
            <table class="kt-table">
              <thead>
                <tr>
                  <th scope="col">Municipio</th>
                  <th scope="col">Proyectos GADLP</th>
                  <th scope="col">Proyectos ABC</th>
                  <th scope="col">Consulta</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in municipalities.data.value" :key="item.id">
                  <th scope="row" class="px-3 py-2 text-start">
                    {{ item.name ?? 'Municipio #' + item.id }}
                  </th>
                  <td class="tabular-nums">{{ item.counts.GADLP ?? 'N/D' }}</td>
                  <td class="tabular-nums">{{ item.counts.ABC ?? 'N/D' }}</td>
                  <td>
                    <button
                      v-if="item.name"
                      type="button"
                      class="kt-btn kt-btn-sm kt-btn-outline"
                      :aria-label="'Consultar proyectos de ' + item.name"
                      @click="selectMunicipality(item)"
                    >
                      Consultar
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
        <template v-else>
          <p v-if="projects.loading.value" role="status" class="text-sm text-muted-foreground">
            Cargando proyectos publicados…
          </p>
          <div
            v-else-if="projects.error.value"
            role="alert"
            class="space-y-2 text-sm text-destructive"
          >
            <p>{{ projects.error.value.message }}</p>
            <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="projects.reload">
              Reintentar
            </button>
          </div>
          <p
            v-else-if="!projects.data.value?.data.length"
            role="status"
            class="text-sm text-muted-foreground"
          >
            Sin proyectos publicados para la institución y el territorio de la consulta.
          </p>
          <template v-else>
            <div
              class="overflow-x-auto rounded-lg border border-input"
              role="region"
              aria-label="Proyectos publicados"
              tabindex="0"
            >
              <table class="kt-table min-w-[40rem]">
                <thead>
                  <tr>
                    <th scope="col">Proyecto</th>
                    <th scope="col">Sector</th>
                    <th scope="col">Municipios</th>
                    <th scope="col">Costo total</th>
                    <th v-if="active === 'GADLP'" scope="col">
                      Presupuesto {{ filters.fiscal_year }}
                    </th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in projects.data.value.data" :key="item.id">
                    <th
                      scope="row"
                      class="min-w-40 max-w-56 px-3 py-2 text-start whitespace-normal"
                    >
                      <span
                        v-if="item.source_code"
                        class="block text-xs font-normal text-muted-foreground"
                        >{{ item.source_code }}</span
                      >
                      <RouterLink
                        :to="{ name: 'investment.projects.show', params: { projectId: item.id } }"
                        class="break-words font-semibold text-mono underline underline-offset-2"
                        >{{ item.short_name || item.name }}</RouterLink
                      >
                    </th>
                    <td>{{ item.sector?.name ?? 'N/D' }}</td>
                    <td class="max-w-52 whitespace-normal">
                      {{
                        item.municipalities.map(({ name }) => name).join(', ') || 'Sin municipios'
                      }}
                    </td>
                    <td class="whitespace-nowrap tabular-nums">
                      {{ formatMoney(item.total_cost_bob) }}
                    </td>
                    <td v-if="active === 'GADLP'" class="whitespace-nowrap tabular-nums">
                      {{ formatMoney(item.annual_budget?.amount_bob ?? null) }}
                    </td>
                    <td><ProjectStatusBadge :status="item.project_status" /></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <TerritoryPagination
              :meta="projects.data.value.meta"
              label="Paginación de proyectos publicados"
              @page="page = $event"
            />
          </template>
        </template>
      </div>
    </div>
  </section>
</template>
