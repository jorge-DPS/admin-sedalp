<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { investmentCatalogPages } from '@/modules/investment/navigation'
import { useAuthStore } from '@/stores/auth'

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
const active = computed(() => currentRoute.value.startsWith('investment.'))
const activeEntry = computed(() =>
  currentRoute.value.startsWith('investment.projects.')
    ? 'investment.projects.index'
    : currentRoute.value,
)
const expanded = ref(active.value)
watch(currentRoute, () => {
  if (active.value) expanded.value = true
})
</script>

<template>
  <div v-if="entries.length" class="kt-menu-item">
    <button
      type="button"
      class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      :class="{ 'bg-secondary': active }"
      :aria-expanded="expanded"
      aria-controls="investment-submenu"
      @click="expanded = !expanded"
    >
      <i
        class="ki-filled ki-chart-line text-lg"
        :class="active ? 'text-cobre' : 'text-muted-foreground'"
        aria-hidden="true"
      />
      <span class="grow">Inversiones</span>
      <i
        class="ki-filled ki-down text-xs text-muted-foreground transition-transform motion-reduce:transition-none"
        :class="{ 'rotate-180': expanded }"
        aria-hidden="true"
      />
    </button>
    <nav
      v-show="expanded"
      id="investment-submenu"
      aria-label="Secciones de inversiones"
      class="ms-5 mt-2 flex flex-col gap-1 border-s border-white/10 ps-3"
    >
      <RouterLink
        v-for="entry in entries"
        :key="entry.name"
        :to="{ name: entry.name }"
        data-kt-drawer-dismiss="true"
        active-class=""
        exact-active-class=""
        class="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        :class="
          activeEntry === entry.name
            ? 'bg-primary/20 font-medium text-cobre'
            : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
        "
      >
        <i class="ki-filled text-base" :class="entry.icon" aria-hidden="true" />
        {{ entry.title }}
      </RouterLink>
    </nav>
  </div>
</template>
