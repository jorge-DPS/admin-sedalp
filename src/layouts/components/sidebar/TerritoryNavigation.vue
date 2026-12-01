<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import SidebarNavGroup from './SidebarNavGroup.vue'

const route = useRoute()
const auth = useAuthStore()
const entry = {
  name: 'territory.municipalities.index',
  title: 'Municipios',
  icon: 'ki-geolocation',
}
const entries = computed(() => (auth.hasPermission('municipalities.view') ? [entry] : []))
const activeEntry = computed(() => (String(route.name).startsWith('territory.') ? entry.name : ''))
</script>

<template>
  <SidebarNavGroup
    title="Territorio"
    icon="ki-geolocation"
    :entries="entries"
    :active-entry="activeEntry"
  />
</template>
