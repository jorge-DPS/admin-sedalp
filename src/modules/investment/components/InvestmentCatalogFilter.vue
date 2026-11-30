<script setup lang="ts">
import { computed, ref, shallowRef, useId } from 'vue'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import { catalogsApi } from '../api/catalogs.api'
import { useInvestmentQuery } from '../composables/useInvestmentQuery'
import type { CatalogEntry, InvestmentCatalog } from '../types/catalogs.types'

const props = defineProps<{ catalog: InvestmentCatalog; label: string; name: string }>()
const selection = defineModel<number | null>({ required: true })
const open = ref(false)
const page = ref(1)
const chosen = shallowRef<CatalogEntry>()
const inputId = useId()
const list = useInvestmentQuery(
  (signal) => catalogsApi.list(props.catalog, page.value, signal),
  () => page.value,
  () => open.value,
)
const entries = computed(() => list.data.value?.data ?? [])
const choiceOnPage = computed(() => entries.value.find((entry) => entry.id === selection.value))
const choice = computed(
  () => choiceOnPage.value ?? (chosen.value?.id === selection.value ? chosen.value : undefined),
)
const lookup = useInvestmentQuery(
  (signal) => catalogsApi.show(props.catalog, selection.value!, signal),
  () => selection.value,
  () => selection.value !== null && !choice.value,
)
const selectedLabel = computed(() => {
  const entry = choice.value ?? lookup.data.value
  if (entry?.id === selection.value) return optionLabel(entry)
  return selection.value === null ? 'Cualquiera' : 'Registro #' + selection.value
})

function optionLabel(entry: CatalogEntry) {
  return entry.active ? entry.name : entry.name + ' (inactivo)'
}
function rememberSelection() {
  chosen.value = choiceOnPage.value
}
</script>

<template>
  <details
    class="min-w-0 rounded-lg border border-border p-3"
    @toggle="open = ($event.currentTarget as HTMLDetailsElement).open"
  >
    <summary
      class="cursor-pointer rounded text-sm font-medium break-words text-mono focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {{ label }} <span class="font-normal text-muted-foreground">· {{ selectedLabel }}</span>
    </summary>
    <div v-if="open" class="mt-3 space-y-2">
      <label :for="inputId" class="sr-only">{{ label }}</label>
      <select
        :id="inputId"
        v-model="selection"
        :name="name"
        class="kt-select w-full text-foreground"
        @change="rememberSelection"
      >
        <option :value="null">Cualquiera</option>
        <option v-if="selection !== null && !choiceOnPage" :value="selection">
          {{ selectedLabel }}
        </option>
        <option v-for="entry in entries" :key="entry.id" :value="entry.id">
          {{ optionLabel(entry) }}
        </option>
      </select>
      <p v-if="list.loading.value" role="status" class="text-sm text-muted-foreground">
        Cargando opciones…
      </p>
      <div v-else-if="list.error.value" role="alert" class="space-y-2 text-sm text-destructive">
        <p>{{ list.error.value.message }}</p>
        <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="list.reload">
          Reintentar opciones
        </button>
      </div>
      <TerritoryPagination
        v-else
        :meta="list.data.value?.meta ?? null"
        :label="'Paginación de ' + label.toLowerCase()"
        @page="page = $event"
      />
    </div>
  </details>
</template>
