<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { investmentCatalogPages } from '@/modules/investment/navigation'
import { useAuthStore } from '@/stores/auth'
import SidebarNavGroup from './SidebarNavGroup.vue'

const route = useRoute()
const auth = useAuthStore()
const entries = computed(() =>
  [
    {
      name: 'investment.projects.index',
      title: 'Proyectos',
      icon: 'ki-briefcase',
      permission: 'investment.projects.view',
    },
    {
      name: 'investment.catalogs.institutions',
      title: 'Instituciones',
      icon: 'ki-office-bag',
      permission: 'investment.catalogs.view',
    },
    {
      name: 'investment.sources.index',
      title: 'Fuentes de información',
      icon: 'ki-document',
      permission: 'investment.sources.view',
    },
    ...investmentCatalogPages.slice(1).map(({ catalog, title, icon }) => ({
      name: 'investment.catalogs.' + catalog,
      title,
      icon,
      permission: 'investment.catalogs.view',
    })),
  ].filter((entry) => auth.hasPermission(entry.permission)),
)
const currentRoute = computed(() => String(route.name ?? ''))
const activeEntry = computed(() =>
  currentRoute.value.startsWith('investment.projects.')
    ? 'investment.projects.index'
    : currentRoute.value,
)
</script>

<template>
  <SidebarNavGroup
    title="Inversiones"
    icon="ki-chart-line"
    :entries="entries"
    :active-entry="activeEntry"
  />
</template>
