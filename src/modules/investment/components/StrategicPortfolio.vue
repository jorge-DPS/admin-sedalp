<script setup lang="ts">
import { computed } from 'vue'
import ProjectStatusBadge from './ProjectStatusBadge.vue'
import StrategicChart from './StrategicChart.vue'
import { formatMoney } from '../utils/money'
import type { StrategicInstitution } from '../utils/institutions'
import type {
  StrategicDistribution,
  StrategicDistributions,
  StrategicMetrics,
} from '../types/strategic.types'

const props = defineProps<{
  data: Record<
    StrategicInstitution,
    { summary: StrategicMetrics; distributions: StrategicDistributions } | null
  >
  fiscalYear: number
  unavailable: boolean
}>()
const institutions = ['GADLP', 'ABC'] as const
const integerFormat = new Intl.NumberFormat('es-BO')
const amountFormat = new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB' })
const count = (value: number | null | undefined) =>
  value == null ? 'N/D' : integerFormat.format(value)
const money = (value: string | null | undefined) => formatMoney(value ?? null)
const chartMoney = (value: number) => amountFormat.format(value)
const overview = computed(() => {
  const gadlp = props.data.GADLP?.summary
  const abc = props.data.ABC?.summary
  return {
    GADLP: [
      ['Proyectos', count(gadlp?.project_count)],
      ['Costo total informado', money(gadlp?.total_cost.known_amount_bob)],
      ['Presupuesto ' + props.fiscalYear, money(gadlp?.annual_budget?.known_amount_bob)],
      ['Proyectos nuevos', count(gadlp?.conditions.new_count)],
    ],
    ABC: [
      ['Proyectos', count(abc?.project_count)],
      ['Costo de la cartera informado', money(abc?.total_cost.known_amount_bob)],
    ],
  }
})
const statusRows = computed(() => {
  const grouped = new Map<
    number | null,
    {
      category: StrategicDistribution['category']
      GADLP?: StrategicDistribution
      ABC?: StrategicDistribution
    }
  >()
  for (const key of institutions) {
    for (const row of props.data[key]?.distributions.project_statuses ?? []) {
      const group = grouped.get(row.category.id) ?? { category: row.category }
      group[key] = row
      grouped.set(row.category.id, group)
    }
  }
  return [...grouped.values()]
})
const statusLabels = computed(() => statusRows.value.map(({ category }) => category.name))
const statusSeries = computed(() =>
  institutions
    .filter((key) => props.data[key])
    .map((key) => ({
      name: key,
      data: statusRows.value.map((row) => row[key]?.metrics.project_count ?? null),
    })),
)
const statusColors: Record<string, string> = { green: '#278354', amber: '#A77C23', red: '#BF4A4D' }
const donuts = computed(() =>
  institutions
    .map((key) => ({
      key,
      rows: props.data[key]?.distributions.project_statuses ?? [],
    }))
    .filter(({ rows }) => rows.length),
)
const breakdown = computed(() => [
  {
    institution: 'GADLP',
    title: 'Ejes estratégicos',
    rows: props.data.GADLP?.distributions.strategic_axes ?? [],
    showsBudget: true,
  },
  {
    institution: 'ABC',
    title: 'Tipos de intervención',
    rows: props.data.ABC?.distributions.intervention_types ?? [],
    showsBudget: false,
  },
])
function amountFor(row: StrategicDistribution, showsBudget: boolean) {
  return showsBudget
    ? row.metrics.annual_budget?.known_amount_bob
    : row.metrics.total_cost.known_amount_bob
}
function amountSeries(group: (typeof breakdown.value)[number]) {
  return [
    {
      name: group.showsBudget ? 'Presupuesto por gestión' : 'Costo total',
      data: group.rows.map((row) => {
        const value = amountFor(row, group.showsBudget)
        return value == null ? null : Number(value)
      }),
    },
  ]
}
</script>

<template>
  <section
    aria-label="Indicadores de la cartera publicada"
    class="grid min-w-0 gap-3 lg:grid-cols-2"
  >
    <div
      v-for="institution in institutions"
      :key="institution"
      class="rounded-xl border border-input bg-background p-4"
    >
      <h2 class="text-sm font-semibold text-mono">{{ institution }}</h2>
      <dl class="mt-3 grid grid-cols-2 gap-3">
        <div
          v-for="[label, value] in overview[institution]"
          :key="label"
          class="min-w-0 border-s border-input ps-3"
        >
          <dt class="text-xs text-muted-foreground">{{ label }}</dt>
          <dd class="mt-0.5 break-words font-semibold tabular-nums text-mono">{{ value }}</dd>
        </div>
      </dl>
      <p v-if="!data[institution]" class="mt-3 text-xs text-muted-foreground">
        Datos publicados no disponibles para esta institución.
      </p>
    </div>
  </section>

  <section class="kt-card min-w-0" aria-labelledby="strategic-status-title">
    <header class="kt-card-header">
      <h2 id="strategic-status-title" class="kt-card-title">Estado de la cartera publicada</h2>
    </header>
    <div v-if="statusRows.length" class="kt-card-content space-y-4">
      <div class="grid min-w-0 gap-4 lg:grid-cols-2">
        <StrategicChart
          v-for="group in donuts"
          :key="group.key"
          :title="'Estados de ' + group.key + ' por color del semáforo'"
          type="donut"
          :labels="group.rows.map((row) => row.category.name)"
          :series="group.rows.map((row) => row.metrics.project_count)"
          :colors="
            group.rows.map((row) => statusColors[row.category.traffic_light ?? ''] ?? '#757D88')
          "
        />
      </div>
      <StrategicChart
        title="Proyectos por estado e institución"
        type="bar"
        :labels="statusLabels"
        :series="statusSeries"
      />
      <div
        class="overflow-x-auto rounded-lg border border-input"
        role="region"
        aria-label="Comparación por estado"
        tabindex="0"
      >
        <table class="kt-table min-w-[34rem]">
          <thead>
            <tr>
              <th scope="col">Estado y semáforo</th>
              <th scope="col">Proyectos GADLP</th>
              <th scope="col">Costo GADLP</th>
              <th scope="col">Proyectos ABC</th>
              <th scope="col">Costo ABC</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in statusRows" :key="row.category.id ?? 'unclassified'">
              <th scope="row" class="px-3 py-2 text-start">
                <ProjectStatusBadge :status="row.category" />
              </th>
              <td class="tabular-nums">{{ count(row.GADLP?.metrics.project_count) }}</td>
              <td class="whitespace-nowrap tabular-nums">
                {{ money(row.GADLP?.metrics.total_cost.known_amount_bob) }}
              </td>
              <td class="tabular-nums">{{ count(row.ABC?.metrics.project_count) }}</td>
              <td class="whitespace-nowrap tabular-nums">
                {{ money(row.ABC?.metrics.total_cost.known_amount_bob) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <p v-else class="kt-card-content text-sm text-muted-foreground" role="status">
      {{
        unavailable
          ? 'No se pudieron consultar todos los estados publicados.'
          : 'No hay proyectos publicados para esta consulta.'
      }}
    </p>
  </section>

  <section class="kt-card min-w-0" aria-labelledby="strategic-distribution-title">
    <header class="kt-card-header">
      <h2 id="strategic-distribution-title" class="kt-card-title">Dónde se invierte</h2>
    </header>
    <div class="kt-card-content grid min-w-0 gap-5 xl:grid-cols-2">
      <div v-for="group in breakdown" :key="group.institution" class="min-w-0 space-y-3">
        <h3 class="text-sm font-semibold text-mono">{{ group.title }} · {{ group.institution }}</h3>
        <template v-if="group.rows.length">
          <StrategicChart
            v-if="group.rows.some((row) => amountFor(row, group.showsBudget) != null)"
            :title="
              group.showsBudget ? 'Presupuesto por eje (Bs)' : 'Costo de la cartera por tipo (Bs)'
            "
            type="bar"
            :labels="group.rows.map((row) => row.category.name)"
            :series="amountSeries(group)"
            :colors="group.showsBudget ? ['#A78745'] : ['#315B79']"
            :format="chartMoney"
            horizontal
          />
          <div
            class="overflow-x-auto rounded-lg border border-input"
            role="region"
            :aria-label="group.title"
            tabindex="0"
          >
            <table class="kt-table min-w-[23rem]">
              <thead>
                <tr>
                  <th scope="col">{{ group.showsBudget ? 'Eje' : 'Tipo' }}</th>
                  <th scope="col">Proyectos</th>
                  <th scope="col">Costo total</th>
                  <th v-if="group.showsBudget" scope="col">Presupuesto</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in group.rows" :key="row.category.id ?? 'unclassified'">
                  <th scope="row" class="px-3 py-2 text-start">{{ row.category.name }}</th>
                  <td class="tabular-nums">{{ row.metrics.project_count }}</td>
                  <td class="whitespace-nowrap tabular-nums">
                    {{ money(row.metrics.total_cost.known_amount_bob) }}
                  </td>
                  <td v-if="group.showsBudget" class="whitespace-nowrap tabular-nums">
                    {{ money(row.metrics.annual_budget?.known_amount_bob) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
        <p v-else class="text-sm text-muted-foreground">
          Distribución no disponible para esta consulta.
        </p>
      </div>
    </div>
  </section>
</template>
