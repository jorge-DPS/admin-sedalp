<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useRoute } from 'vue-router'

const props = defineProps<{
  title: string
  icon: string
  entries: { name: string; title: string; icon: string }[]
  activeEntry: string
}>()
const route = useRoute()
const submenu = useId()
const active = computed(() => props.entries.some(({ name }) => name === props.activeEntry))
const expanded = ref(active.value)

watch(
  [() => route.name, active],
  () => {
    if (active.value) expanded.value = true
  },
  { immediate: true },
)
</script>

<template>
  <li v-if="entries.length">
    <button
      type="button"
      class="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start text-sm font-medium text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobre"
      :class="{ 'bg-secondary': active }"
      :aria-expanded="expanded"
      :aria-controls="submenu"
      @click="expanded = !expanded"
    >
      <i
        class="ki-filled text-lg"
        :class="[icon, active ? 'text-cobre' : 'text-muted-foreground']"
        aria-hidden="true"
      />
      <span class="min-w-0 flex-1">{{ title }}</span>
      <i
        class="ki-filled ki-down text-xs text-muted-foreground"
        :class="{ 'rotate-180': expanded }"
        aria-hidden="true"
      />
    </button>
    <ul v-show="expanded" :id="submenu" class="mt-1 space-y-1 ps-4">
      <li v-for="entry in entries" :key="entry.name">
        <RouterLink v-slot="{ href, navigate, isExactActive }" :to="{ name: entry.name }" custom>
          <a
            :href="href"
            :aria-current="
              isExactActive ? 'page' : activeEntry === entry.name ? 'location' : undefined
            "
            data-kt-drawer-dismiss="true"
            class="flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobre"
            :class="
              activeEntry === entry.name
                ? 'bg-secondary font-medium text-cobre'
                : 'text-muted-foreground'
            "
            @click="navigate"
          >
            <i class="ki-filled text-base" :class="entry.icon" aria-hidden="true" />
            <span class="min-w-0 break-words">{{ entry.title }}</span>
          </a>
        </RouterLink>
      </li>
    </ul>
  </li>
</template>
