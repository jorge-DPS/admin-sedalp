<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { investmentCatalogPermissions } from '@/modules/investment/navigation'
import { useAuthStore } from '@/stores/auth'
import SidebarNavGroup from './SidebarNavGroup.vue'

const route = useRoute()
const auth = useAuthStore()
const entries = computed(() =>
  [
    {
      name: 'investment.panel',
      title: 'Panel Estratégico',
      icon: 'ki-chart-line',
      permitted: auth.hasPermission('investment.projects.view'),
    },
    {
      name: 'investment.projects.index',
      title: 'Proyectos',
      icon: 'ki-briefcase',
      permitted: auth.hasPermission('investment.projects.view'),
    },
    {
      name: 'investment.catalogs.index',
      title: 'Catálogos de inversiones',
      icon: 'ki-category',
      permitted: auth.hasAnyPermission(investmentCatalogPermissions),
    },
  ].filter(({ permitted }) => permitted),
)
const activeEntry = computed(() =>
  String(route.name).startsWith('investment.projects.')
    ? 'investment.projects.index'
    : String(route.name ?? ''),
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
