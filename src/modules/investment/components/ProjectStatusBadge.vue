<script setup lang="ts">
import { computed } from 'vue'
import type { ProjectCatalogEntry } from '../types/project.types'

const props = defineProps<{ status?: ProjectCatalogEntry | null }>()
const badgeClasses: Record<string, string> = {
  green: 'kt-badge-success',
  amber: 'kt-badge-warning',
  red: 'kt-badge-destructive',
}
const badgeClass = computed(
  () => badgeClasses[props.status?.traffic_light ?? ''] ?? 'kt-badge-secondary',
)
</script>

<template>
  <span v-if="status" class="kt-badge kt-badge-outline whitespace-normal" :class="badgeClass">
    {{ status.name }}
  </span>
  <span v-else class="text-muted-foreground">Sin estado</span>
</template>
