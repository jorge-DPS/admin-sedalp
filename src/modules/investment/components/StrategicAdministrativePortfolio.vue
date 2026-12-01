<script setup lang="ts">
import { computed, ref } from 'vue'
import MunicipalitySelect from '@/modules/territory/components/MunicipalitySelect.vue'
import TerritoryCatalogSelect from '@/modules/territory/components/TerritoryCatalogSelect.vue'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import { canViewTerritorialMap } from '@/modules/maps/permissions'
import { useAuthStore } from '@/stores/auth'
import { catalogsApi } from '../api/catalogs.api'
import { projectsApi } from '../api/projects.api'
import { useInvestmentQuery } from '../composables/useInvestmentQuery'
import { strategicInstitution, type StrategicInstitution } from '../utils/institutions'
import { formatMoney } from '../utils/money'
import type { CatalogEntry } from '../types/catalogs.types'
import type { ProjectFilters } from '../types/project.types'
import ProjectStatusBadge from './ProjectStatusBadge.vue'

const auth = useAuthStore()
const canManage = computed(
  () =>
    auth.hasPermission('investment.projects.create') &&
    auth.hasPermission('investment.catalogs.view'),
)
const canReadCatalogs = computed(() => auth.hasPermission('investment.catalogs.view'))
const regionId = ref<number | null>(null)
const provinceId = ref<number | null>(null)
const municipalityId = ref<number | null>(null)
const search = ref('')
const scope = ref<Pick<ProjectFilters, 'region_id' | 'province_id' | 'municipality_id'>>({})
const projectSearch = ref('')
const page = ref(1)
const institutions = useInvestmentQuery(
  async (signal) => {
    const rows: Partial<Record<StrategicInstitution, CatalogEntry>> = {}
    let page = 1
    let lastPage = 1
    do {
      const result = await catalogsApi.list('institutions', page, signal)
      for (const item of result.data) {
        const code = strategicInstitution(item)
        if (code && (!rows[code] || item.code?.trim().toUpperCase() === code)) rows[code] = item
      }
      lastPage = result.meta.last_page
    } while (++page <= lastPage && !signal.aborted)
    return rows
  },
  () => auth.currentUser?.id,
  () => canReadCatalogs.value,
)
function countFor(code: StrategicInstitution) {
  const institution = computed(() => institutions.data.value?.[code]?.id)
  return useInvestmentQuery(
    async (signal) =>
      (
        await projectsApi.list(
          {
            ...scope.value,
            institution_id: institution.value,
            search: projectSearch.value || undefined,
            per_page: 1,
          },
          signal,
        )
      ).meta.total,
    () => [scope.value, projectSearch.value, institution.value],
    () => institution.value !== undefined,
  )
}
const counts = { GADLP: countFor('GADLP'), ABC: countFor('ABC') }
const institutionsOfInterest = ['GADLP', 'ABC'] as const
const projects = useInvestmentQuery(
  (signal) =>
    projectsApi.list(
      { ...scope.value, search: projectSearch.value || undefined, page: page.value, per_page: 12 },
      signal,
    ),
  () => [scope.value, projectSearch.value, page.value],
)
function apply() {
  page.value = 1
  const nextScope = {
    region_id: regionId.value ?? undefined,
    province_id: provinceId.value ?? undefined,
    municipality_id: municipalityId.value ?? undefined,
  }
  if (
    Object.keys(nextScope).some((key) => {
      const name = key as keyof typeof nextScope
      return scope.value[name] !== nextScope[name]
    })
  )
    scope.value = nextScope
  projectSearch.value = search.value.trim()
}
</script>

<template>
  <section class="kt-card min-w-0" aria-labelledby="administrative-scope-heading">
    <header class="kt-card-header flex-wrap gap-3">
      <h2 id="administrative-scope-heading" class="kt-card-title">Distribución territorial</h2>
      <RouterLink
        v-if="canViewTerritorialMap(auth.hasPermission)"
        :to="{ name: 'maps.index' }"
        class="kt-btn kt-btn-sm kt-btn-outline"
      >
        <i class="ki-filled ki-map" aria-hidden="true" /> Visor territorial
      </RouterLink>
    </header>
    <form class="kt-card-content space-y-4" @submit.prevent="apply">
      <div class="grid min-w-0 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <TerritoryCatalogSelect
          v-if="auth.hasPermission('regions.view')"
          id="administrative-panel-region"
          v-model="regionId"
          kind="regions"
        />
        <TerritoryCatalogSelect
          v-if="auth.hasPermission('provinces.view')"
          id="administrative-panel-province"
          v-model="provinceId"
          kind="provinces"
        />
        <label class="grid min-w-0 gap-1.5 text-sm font-medium text-mono">
          Buscar proyectos
          <input
            v-model="search"
            maxlength="150"
            type="search"
            class="kt-input"
            placeholder="Nombre o código…"
          />
        </label>
      </div>
      <details
        v-if="auth.hasPermission('municipalities.view')"
        class="rounded-lg border border-input px-3 py-2"
      >
        <summary
          class="w-fit cursor-pointer rounded text-sm font-medium text-mono focus-visible:outline-2 focus-visible:outline-primary"
        >
          Filtrar por municipio<span v-if="municipalityId !== null" class="text-muted-foreground">
            · Municipio seleccionado</span
          >
        </summary>
        <MunicipalitySelect
          id="administrative-panel-municipality"
          v-model="municipalityId"
          :province-id="provinceId"
          :region-id="regionId"
          class="mt-3 max-w-xl"
        />
      </details>
      <button type="submit" class="kt-btn kt-btn-outline">Aplicar filtros</button>
    </form>
  </section>

  <section class="grid gap-3 sm:grid-cols-2" aria-label="Indicadores generales administrativos">
    <div
      v-for="code in institutionsOfInterest"
      :key="code"
      class="rounded-xl border border-input bg-background p-4"
    >
      <h2 class="text-sm font-semibold text-mono">{{ code }}</h2>
      <p class="mt-1 text-sm text-muted-foreground">Proyectos registrados para esta consulta</p>
      <p
        v-if="institutions.loading.value || counts[code].loading.value"
        class="mt-1 text-sm text-muted-foreground"
        role="status"
      >
        Consultando…
      </p>
      <div
        v-else-if="counts[code].error.value"
        class="mt-1 flex flex-wrap items-center gap-2"
        role="alert"
      >
        <p class="text-sm text-destructive">{{ counts[code].error.value?.message }}</p>
        <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="counts[code].reload">
          Reintentar
        </button>
      </div>
      <p v-else class="mt-1 font-semibold tabular-nums text-mono">
        {{ counts[code].data.value ?? 'No disponible' }}
      </p>
    </div>
  </section>
  <div
    v-if="institutions.error.value"
    role="alert"
    class="flex flex-wrap items-center gap-2 text-sm text-destructive"
  >
    {{ institutions.error.value.message }}
    <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="institutions.reload">
      Reintentar instituciones
    </button>
  </div>

  <section
    class="rounded-xl border border-input bg-background p-4"
    aria-labelledby="administrative-pending-heading"
  >
    <h2 id="administrative-pending-heading" class="text-sm font-semibold text-mono">
      Indicadores pendientes de la API administrativa
    </h2>
    <p class="mt-1 text-sm leading-6 text-muted-foreground">
      Totales financieros, estado consolidado y semáforos de la cartera, distribución por ejes de
      GADLP y tipos de ABC, totales por territorio y prioridad de diálogo. La ficha de cada proyecto
      permite comprobar estos datos de origen.
    </p>
  </section>

  <section class="kt-card min-w-0" aria-labelledby="administrative-projects-heading">
    <header class="kt-card-header flex-wrap gap-2">
      <h2 id="administrative-projects-heading" class="kt-card-title">
        Ficha de consulta administrativa
      </h2>
      <div class="flex flex-wrap gap-2">
        <RouterLink
          :to="{ name: 'investment.projects.index' }"
          class="kt-btn kt-btn-sm kt-btn-outline"
          >Gestionar proyectos</RouterLink
        >
        <RouterLink
          v-if="canManage"
          :to="{ name: 'investment.projects.create' }"
          class="kt-btn kt-btn-sm kt-btn-primary"
          >Registrar proyecto</RouterLink
        >
      </div>
    </header>
    <div class="kt-card-content space-y-3">
      <p v-if="projects.loading.value" role="status" class="text-sm text-muted-foreground">
        Cargando proyectos registrados…
      </p>
      <div v-else-if="projects.error.value" role="alert" class="space-y-2 text-sm text-destructive">
        <p>{{ projects.error.value.message }}</p>
        <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="projects.reload">
          Reintentar
        </button>
      </div>
      <p
        v-else-if="!projects.data.value?.data.length"
        role="status"
        class="text-sm text-muted-foreground"
      >
        No hay proyectos registrados para esta consulta.
      </p>
      <template v-else>
        <div
          class="overflow-x-auto rounded-lg border border-input"
          role="region"
          aria-label="Proyectos administrativos"
          tabindex="0"
        >
          <table class="kt-table min-w-[42rem]">
            <thead>
              <tr>
                <th scope="col">Proyecto</th>
                <th scope="col">Institución</th>
                <th scope="col">Estado</th>
                <th scope="col">Clasificación</th>
                <th scope="col">Municipios beneficiados</th>
                <th scope="col">Costo total</th>
                <th scope="col">Publicación</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in projects.data.value.data" :key="item.id">
                <th scope="row" class="max-w-52 whitespace-normal px-3 py-2 text-start">
                  <RouterLink
                    :to="{ name: 'investment.projects.show', params: { projectId: item.id } }"
                    class="break-words font-semibold text-mono underline underline-offset-2"
                    >{{ item.short_name || item.name }}</RouterLink
                  >
                </th>
                <td class="max-w-44 whitespace-normal">{{ item.institution?.name ?? 'N/D' }}</td>
                <td><ProjectStatusBadge :status="item.project_status" /></td>
                <td class="max-w-44 whitespace-normal text-xs">
                  <p v-if="item.strategic_axis">
                    <span class="text-muted-foreground">Eje</span> {{ item.strategic_axis.name }}
                  </p>
                  <p v-if="item.intervention_type">
                    <span class="text-muted-foreground">Tipo</span>
                    {{ item.intervention_type.name }}
                  </p>
                  <span
                    v-if="!item.strategic_axis && !item.intervention_type"
                    class="text-muted-foreground"
                    >Sin clasificación</span
                  >
                </td>
                <td class="max-w-52 whitespace-normal">
                  {{ item.municipalities?.map(({ name }) => name).join(', ') || 'Sin municipios' }}
                </td>
                <td class="whitespace-nowrap tabular-nums">
                  {{ formatMoney(item.total_cost_bob) }}
                </td>
                <td>{{ item.is_published ? 'Publicado' : 'Sin publicar' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <TerritoryPagination
          :meta="projects.data.value.meta"
          label="Paginación de proyectos administrativos"
          @page="page = $event"
        />
      </template>
    </div>
  </section>
</template>
