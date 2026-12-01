<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import {
  canImportBoundaries,
  canViewBoundaries,
  canViewTerritorialMap,
} from '@/modules/maps/permissions'
import SidebarNavGroup from './SidebarNavGroup.vue'

const route = useRoute()
const auth = useAuthStore()
const boundariesRoute = computed(() =>
  canViewBoundaries(auth.hasPermission) ? 'maps.boundaries' : 'maps.boundaries.import',
)
const entries = computed(() =>
  [
    {
      name: 'maps.index',
      title: 'Visor territorial',
      icon: 'ki-geolocation',
      visible: canViewTerritorialMap(auth.hasPermission),
    },
    {
      name: boundariesRoute.value,
      title: 'Delimitaciones',
      icon: 'ki-map',
      visible: canViewBoundaries(auth.hasPermission) || canImportBoundaries(auth.hasPermission),
    },
    {
      name: 'maps.layers',
      title: 'Capas temáticas',
      icon: 'ki-folder',
      visible: auth.hasPermission('maps.view'),
    },
  ].filter((entry) => entry.visible),
)
const activeEntry = computed(() =>
  route.name === 'maps.boundaries.import' ? boundariesRoute.value : String(route.name ?? ''),
)
</script>

<template>
  <SidebarNavGroup
    title="Cartografía"
    icon="ki-map"
    :entries="entries"
    :active-entry="activeEntry"
  />
</template>
