<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'

interface ChartInstance {
  render(): Promise<unknown>
  destroy(): void
}

const props = defineProps<{
  title: string
  type: 'donut' | 'bar'
  labels: string[]
  series: number[] | { name: string; data: (number | null)[] }[]
  colors?: string[]
  horizontal?: boolean
  format?: (value: number) => string
}>()
const target = useTemplateRef<HTMLElement>('target')
const unavailable = computed(() => !props.labels.length)
watch(
  () =>
    [target.value, props.type, props.labels, props.series, props.colors, props.horizontal] as const,
  ([element], _, onCleanup) => {
    if (!element || unavailable.value) return
    const { ApexCharts } = window as Window & {
      ApexCharts?: new (el: HTMLElement, options: Record<string, unknown>) => ChartInstance
    }
    if (!ApexCharts) return
    const labels = props.labels.map((label) => label.replaceAll('<', '‹').replaceAll('>', '›'))
    const countScale = props.type === 'bar' && !props.horizontal
    const maxCount = countScale
      ? Math.max(
          1,
          ...props.series.flatMap((item) =>
            typeof item === 'number' ? [item] : item.data.map((value) => value ?? 0),
          ),
        )
      : 0
    const chart = new ApexCharts(element, {
      chart: {
        type: props.type,
        height: props.horizontal ? Math.max(235, labels.length * 33 + 40) : 275,
        toolbar: { show: false },
        animations: { enabled: false },
        fontFamily: 'inherit',
      },
      colors: props.colors ?? ['#A78745', '#315B79'],
      labels,
      series: props.series,
      xaxis: { categories: labels },
      ...(countScale
        ? {
            yaxis: {
              min: 0,
              ...(maxCount < 6 ? { max: maxCount, tickAmount: maxCount } : {}),
              decimalsInFloat: 0,
            },
          }
        : {}),
      plotOptions: { bar: { horizontal: Boolean(props.horizontal), borderRadius: 3 } },
      dataLabels: { enabled: false },
      legend: { position: 'bottom' },
      tooltip: { y: { formatter: props.format } },
      noData: { text: 'Sin registros publicados' },
      responsive: [
        {
          breakpoint: 730,
          options: {
            legend: { position: 'bottom' },
            xaxis: { labels: { rotate: -45, trim: true } },
          },
        },
      ],
    })
    onCleanup(() => chart.destroy())
    void chart.render().catch(() => {
      // Las tablas contiguas conservan los valores si no se puede dibujar.
    })
  },
  { flush: 'post' },
)
</script>

<template>
  <figure v-if="!unavailable" class="min-w-0">
    <figcaption class="text-sm font-medium text-mono">{{ title }}</figcaption>
    <div ref="target" class="min-w-0" />
  </figure>
</template>

<style scoped>
:deep(.apexcharts-text) {
  fill: var(--muted-foreground);
}
:deep(.apexcharts-legend-text) {
  color: var(--foreground) !important;
}
</style>
