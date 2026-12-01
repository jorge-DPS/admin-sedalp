<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AccessPageHeader from '@/components/ui/AccessPageHeader.vue'
import StrategicAdministrativePortfolio from '../components/StrategicAdministrativePortfolio.vue'
import StrategicPublicPreview from '../components/StrategicPublicPreview.vue'

const route = useRoute()
const router = useRouter()
const publicPreview = computed(() => route.query.vista === 'publica')
function showPreview(visible: boolean) {
  if (visible === publicPreview.value) return
  return router.push({ name: 'investment.panel', query: visible ? { vista: 'publica' } : {} })
}
</script>

<template>
  <AccessPageHeader
    title="Panel Estratégico"
    description="Revisa los proyectos registrados y consulta la información disponible para el portal."
  />
  <div class="kt-container-fixed flex min-w-0 flex-col gap-4 pb-6">
    <div
      class="flex flex-wrap gap-2 border-b border-input pb-3"
      role="group"
      aria-label="Vista del Panel Estratégico"
    >
      <button
        type="button"
        class="kt-btn"
        :class="publicPreview ? 'kt-btn-outline' : 'kt-btn-primary'"
        :aria-pressed="!publicPreview"
        @click="showPreview(false)"
      >
        Gestión administrativa
      </button>
      <button
        type="button"
        class="kt-btn"
        :class="publicPreview ? 'kt-btn-primary' : 'kt-btn-outline'"
        :aria-pressed="publicPreview"
        @click="showPreview(true)"
      >
        Vista previa pública
      </button>
    </div>
    <StrategicPublicPreview v-if="publicPreview" />
    <StrategicAdministrativePortfolio v-else />
  </div>
</template>
