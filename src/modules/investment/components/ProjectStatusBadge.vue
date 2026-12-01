<script setup lang="ts">
import { computed } from 'vue'
import type { ProjectCatalogEntry } from '../types/project.types'

const props = defineProps<{ status?: Pick<ProjectCatalogEntry, 'name' | 'traffic_light'> | null }>()
const badgeClasses: Record<string, string> = {
  green: 'kt-badge-success',
  amber: 'kt-badge-warning',
  red: 'kt-badge-destructive',
}
const trafficLightLabels: Record<string, string> = { green: 'Verde', amber: 'Ámbar', red: 'Rojo' }
const trafficLight = computed(() => trafficLightLabels[props.status?.traffic_light ?? ''])
const badgeClass = computed(
  () => badgeClasses[props.status?.traffic_light ?? ''] ?? 'kt-badge-secondary',
)
</script>

<template>
  <span v-if="status" class="kt-badge kt-badge-outline whitespace-normal" :class="badgeClass">
    {{ status.name }}<span v-if="trafficLight" class="sr-only"> · Semáforo {{ trafficLight }}</span>
  </span>
  <span v-else class="text-muted-foreground">Sin estado</span>
</template>
