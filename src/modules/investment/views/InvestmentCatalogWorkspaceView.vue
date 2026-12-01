<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AccessPageHeader from '@/components/ui/AccessPageHeader.vue'
import { useAuthStore } from '@/stores/auth'
import { investmentCatalogPages, type InvestmentCatalogTab } from '../navigation'
import InvestmentCatalogView from './InvestmentCatalogView.vue'
import InvestmentSourcesView from './InvestmentSourcesView.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const tabs = computed(() => [
  ...(auth.hasPermission('investment.catalogs.view')
    ? investmentCatalogPages.map(({ catalog, title }) => ({ id: catalog, title }))
    : []),
  ...(auth.hasPermission('investment.sources.view')
    ? [{ id: 'sources' as const, title: 'Fuentes de información' }]
    : []),
])
const activeTab = computed(
  () => tabs.value.find(({ id }) => id === route.query.tab)?.id ?? tabs.value[0]?.id,
)
function showTab(id: InvestmentCatalogTab) {
  if (id !== activeTab.value)
    return router.push({ name: 'investment.catalogs.index', query: { tab: id } })
}
async function navigateTabs(event: KeyboardEvent) {
  const index = tabs.value.findIndex(({ id }) => id === activeTab.value)
  const total = tabs.value.length
  if (total < 2) return
  const destination =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? total - 1
        : event.key === 'ArrowLeft'
          ? (index - 1 + total) % total
          : event.key === 'ArrowRight'
            ? (index + 1) % total
            : -1
  if (destination < 0) return
  event.preventDefault()
  const tab = tabs.value[destination]
  if (!tab) return
  await showTab(tab.id)
  await nextTick()
  document.getElementById('inversion-tab-' + activeTab.value)?.focus({ preventScroll: true })
}
</script>

<template>
  <AccessPageHeader
    title="Catálogos de inversiones"
    description="Administra las clasificaciones y las fuentes que utilizan los proyectos."
  />
  <div class="kt-container-fixed min-w-0 space-y-4 pb-6">
    <div
      role="tablist"
      aria-label="Catálogos de inversiones"
      class="flex flex-wrap gap-1.5 rounded-xl border border-input bg-background p-2"
      @keydown="navigateTabs"
    >
      <button
        v-for="tab in tabs"
        :id="'inversion-tab-' + tab.id"
        :key="tab.id"
        type="button"
        role="tab"
        aria-controls="investment-catalog-panel"
        :aria-selected="activeTab === tab.id"
        :tabindex="activeTab === tab.id ? 0 : -1"
        class="kt-btn kt-btn-sm min-h-9"
        :class="activeTab === tab.id ? 'kt-btn-primary' : 'kt-btn-ghost'"
        @click="showTab(tab.id)"
      >
        {{ tab.title }}
      </button>
    </div>
    <div
      v-if="activeTab"
      id="investment-catalog-panel"
      role="tabpanel"
      :aria-labelledby="'inversion-tab-' + activeTab"
      tabindex="0"
      class="min-w-0"
    >
      <InvestmentSourcesView v-if="activeTab === 'sources'" />
      <InvestmentCatalogView v-else :key="activeTab" :catalog="activeTab" />
    </div>
  </div>
</template>
