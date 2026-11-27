<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter, type LocationQuery } from 'vue-router'
import AccessPageHeader from '@/components/ui/AccessPageHeader.vue'
import MunicipalitySelect from '@/modules/territory/components/MunicipalitySelect.vue'
import TerritoryCatalogSelect from '@/modules/territory/components/TerritoryCatalogSelect.vue'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import { getApiError, type ApiError } from '@/shared/api/errors'
import type { PaginationMeta } from '@/shared/api/types'
import { useAuthStore } from '@/stores/auth'
import { catalogsApi } from '../api/catalogs.api'
import { projectsApi } from '../api/projects.api'
import ProjectStatusBadge from '../components/ProjectStatusBadge.vue'
import type { Project, ProjectFilters, ProjectSort } from '../types/project.types'
import { formatMoney } from '../utils/money'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const catalogFields = [
  { key: 'institution_id', catalog: 'institutions', label: 'Institución' },
  { key: 'sector_id', catalog: 'sectors', label: 'Sector' },
  { key: 'strategic_axis_id', catalog: 'strategic_axes', label: 'Eje estratégico' },
  { key: 'intervention_type_id', catalog: 'intervention_types', label: 'Tipo de intervención' },
  { key: 'project_status_id', catalog: 'project_statuses', label: 'Estado' },
] as const
const sortFields: Record<ProjectSort, string> = {
  id: 'Registro',
  name: 'Nombre',
  source_code: 'Código de origen',
  source_year: 'Año de origen',
  total_cost_bob: 'Costo total',
  created_at: 'Fecha de registro',
  updated_at: 'Última actualización',
}
const canCreate = computed(
  () =>
    auth.hasPermission('investment.projects.create') &&
    auth.hasPermission('investment.catalogs.view'),
)
const canEdit = computed(() => auth.hasPermission('investment.projects.update'))
const canReadCatalogs = computed(() => auth.hasPermission('investment.catalogs.view'))
const selectors = shallowRef<Awaited<ReturnType<typeof catalogsApi.selectors>> | null>(null)
const selectorError = ref('')
const selectorsLoading = ref(false)
let selectorRequest: AbortController | undefined

function queryNumber(value: unknown, min = 1, max = Number.MAX_SAFE_INTEGER): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null
  const number = Number(value)
  return Number.isSafeInteger(number) && number >= min && number <= max ? number : null
}

function filterDraft(query: LocationQuery = {}) {
  const regionId = queryNumber(query.region_id)
  const sort =
    typeof query.sort_by === 'string' && Object.hasOwn(sortFields, query.sort_by)
      ? (query.sort_by as ProjectSort)
      : ''
  return {
    search: typeof query.search === 'string' ? query.search.trim().slice(0, 150) : '',
    institution_id: queryNumber(query.institution_id),
    sector_id: queryNumber(query.sector_id),
    strategic_axis_id: queryNumber(query.strategic_axis_id),
    intervention_type_id: queryNumber(query.intervention_type_id),
    project_status_id: queryNumber(query.project_status_id),
    province_id: queryNumber(query.province_id),
    municipality_id: queryNumber(query.municipality_id),
    region_id: regionId,
    region_date:
      regionId !== null &&
      typeof query.region_date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(query.region_date)
        ? query.region_date
        : '',
    source_year: queryNumber(query.source_year, 1900, 2100),
    per_page: queryNumber(query.per_page, 1, 100) ?? 15,
    sort_by: sort as ProjectSort | '',
    sort_direction: query.sort_direction === 'asc' ? ('asc' as const) : ('desc' as const),
  }
}
const draft = ref(filterDraft(route.query))
const currentFilters = computed(() => filterDraft(route.query))
const hasFilters = computed(() =>
  Object.entries(currentFilters.value).some(
    ([key, value]) =>
      !['sort_by', 'sort_direction', 'per_page'].includes(key) && value !== null && value !== '',
  ),
)
const advancedOpen = ref(
  Object.entries(draft.value).some(
    ([key, value]) =>
      !['search', 'sort_direction', 'per_page'].includes(key) && value !== null && value !== '',
  ),
)
const projects = shallowRef<Project[]>([])
const meta = shallowRef<PaginationMeta | null>(null)
const loading = ref(true)
const error = shallowRef<ApiError | null>(null)
const success = ref('')
let projectRequest: AbortController | undefined

function requestParams(filters: ReturnType<typeof filterDraft>, page: number): ProjectFilters {
  const params: ProjectFilters = { page, per_page: filters.per_page }
  for (const { key } of catalogFields) {
    const id = filters[key]
    if (id !== null) params[key] = id
  }
  if (filters.search.trim()) params.search = filters.search.trim()
  if (filters.province_id !== null) params.province_id = filters.province_id
  if (filters.municipality_id !== null) params.municipality_id = filters.municipality_id
  if (filters.region_id !== null) {
    params.region_id = filters.region_id
    if (filters.region_date) params.region_date = filters.region_date
  }
  if (
    typeof filters.source_year === 'number' &&
    filters.source_year >= 1900 &&
    filters.source_year <= 2100
  ) {
    params.source_year = filters.source_year
  }
  if (filters.sort_by) {
    params.sort_by = filters.sort_by
    params.sort_direction = filters.sort_direction
  }
  return params
}

async function loadProjects() {
  projectRequest?.abort()
  const controller = new AbortController()
  projectRequest = controller
  loading.value = true
  success.value =
    typeof history.state?.investmentSuccess === 'string' ? history.state.investmentSuccess : ''
  error.value = null
  try {
    const page = queryNumber(route.query.page) ?? 1
    const result = await projectsApi.list(
      requestParams(currentFilters.value, page),
      controller.signal,
    )
    if (controller.signal.aborted) return
    if (page > result.meta.last_page) {
      await router.replace({
        name: 'investment.projects.index',
        query: { ...route.query, page: result.meta.last_page },
      })
      return
    }
    projects.value = result.data
    meta.value = result.meta
  } catch (failure) {
    if (!controller.signal.aborted) {
      error.value = getApiError(failure)
      projects.value = []
      meta.value = null
    }
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

async function loadSelectors() {
  selectorRequest?.abort()
  if (!canReadCatalogs.value) {
    selectors.value = null
    selectorsLoading.value = false
    return
  }
  const controller = new AbortController()
  selectorRequest = controller
  selectorError.value = ''
  selectorsLoading.value = true
  try {
    const result = await catalogsApi.selectors(controller.signal)
    if (!controller.signal.aborted) selectors.value = result
  } catch (failure) {
    if (!controller.signal.aborted) selectorError.value = getApiError(failure).message
  } finally {
    if (!controller.signal.aborted) selectorsLoading.value = false
  }
}

watch(
  () => (route.name === 'investment.projects.index' ? route.query : null),
  (query) => {
    if (!query) return
    draft.value = filterDraft(query)
    void loadProjects()
  },
  { immediate: true },
)
watch(canReadCatalogs, loadSelectors, { immediate: true })
onScopeDispose(() => {
  projectRequest?.abort()
  selectorRequest?.abort()
})

function applyFilters() {
  const query = requestParams(draft.value, 1)
  return router.push({ name: 'investment.projects.index', query: { ...query, page: undefined } })
}

function changePage(page: number) {
  return router.push({ name: 'investment.projects.index', query: { ...route.query, page } })
}
</script>

<template>
  <AccessPageHeader
    title="Proyectos"
    description="Consulta y administra la cartera institucional de inversiones."
    :action-label="canCreate ? 'Registrar proyecto' : ''"
    @action="router.push({ name: 'investment.projects.create', query: route.query })"
  />

  <div class="kt-container-fixed space-y-4">
    <p
      v-if="success"
      class="rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-foreground"
      role="status"
    >
      {{ success }}
    </p>
    <section aria-label="Filtros de proyectos" class="kt-card">
      <div class="kt-card-content space-y-4">
        <form class="flex flex-wrap items-end gap-3" @submit.prevent="applyFilters">
          <label class="flex min-w-0 grow flex-col gap-1.5 text-sm font-medium text-mono">
            Buscar proyectos
            <input
              v-model="draft.search"
              name="search"
              type="search"
              class="kt-input w-full text-foreground"
              maxlength="150"
              placeholder="Nombre o código de origen…"
            />
          </label>
          <button class="kt-btn kt-btn-primary" type="submit">
            <i class="ki-filled ki-magnifier" aria-hidden="true" /> Buscar
          </button>
          <RouterLink
            v-if="hasFilters || route.query.sort_by"
            :to="{ name: 'investment.projects.index' }"
            class="kt-btn kt-btn-outline"
          >
            Limpiar filtros
          </RouterLink>
        </form>

        <details
          :open="advancedOpen"
          @toggle="advancedOpen = ($event.currentTarget as HTMLDetailsElement).open"
        >
          <summary
            class="w-fit cursor-pointer rounded text-sm font-medium text-mono focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Filtros avanzados
          </summary>
          <form class="mt-4 space-y-4" @submit.prevent="applyFilters">
            <div
              v-if="canReadCatalogs"
              class="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3"
            >
              <label
                v-for="field in catalogFields"
                :key="field.key"
                class="flex flex-col gap-1.5 text-sm font-medium text-mono"
              >
                {{ field.label }}
                <select
                  v-model="draft[field.key]"
                  :name="field.key"
                  class="kt-select w-full text-foreground"
                  :disabled="selectorsLoading || Boolean(selectorError)"
                >
                  <option :value="null">{{ selectorsLoading ? 'Cargando…' : 'Cualquiera' }}</option>
                  <option
                    v-if="
                      draft[field.key] !== null &&
                      !selectors?.[field.catalog]?.some((item) => item.id === draft[field.key])
                    "
                    :value="draft[field.key]"
                  >
                    Registro #{{ draft[field.key] }}
                  </option>
                  <option
                    v-for="item in selectors?.[field.catalog] ?? []"
                    :key="item.id"
                    :value="item.id"
                  >
                    {{ item.name }}
                  </option>
                </select>
              </label>
              <div
                v-if="selectorError"
                class="text-sm text-destructive sm:col-span-2 xl:col-span-3"
                role="alert"
              >
                {{ selectorError }}
                <button
                  class="kt-btn kt-btn-outline kt-btn-sm ms-2"
                  type="button"
                  @click="loadSelectors"
                >
                  Reintentar catálogos
                </button>
              </div>
            </div>
            <fieldset
              class="grid grid-cols-1 items-start gap-4 border-t border-border pt-3 sm:grid-cols-2 xl:grid-cols-3"
            >
              <legend class="pe-2 text-sm font-semibold text-mono">Territorio</legend>
              <TerritoryCatalogSelect
                v-if="auth.hasPermission('regions.view')"
                id="investment-filter-region"
                v-model="draft.region_id"
                kind="regions"
              />
              <label
                v-if="auth.hasPermission('regions.view')"
                class="flex flex-col gap-1.5 text-sm font-medium text-mono"
              >
                Fecha de pertenencia regional
                <input
                  v-model="draft.region_date"
                  name="region_date"
                  type="date"
                  class="kt-input w-full text-foreground"
                  :disabled="draft.region_id === null"
                />
              </label>
              <TerritoryCatalogSelect
                v-if="auth.hasPermission('provinces.view')"
                id="investment-filter-province"
                v-model="draft.province_id"
                kind="provinces"
              />
              <MunicipalitySelect
                v-if="auth.hasPermission('municipalities.view')"
                id="investment-filter-municipality"
                v-model="draft.municipality_id"
              />
              <p
                v-if="
                  !auth.hasAnyPermission('regions.view', 'provinces.view', 'municipalities.view')
                "
                class="text-sm text-muted-foreground"
              >
                No tienes permisos para consultar los catálogos territoriales.
              </p>
            </fieldset>
            <div
              class="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2 xl:grid-cols-4"
            >
              <label class="flex flex-col gap-1.5 text-sm font-medium text-mono">
                Año de origen
                <input
                  v-model.number="draft.source_year"
                  name="source_year"
                  type="number"
                  min="1900"
                  max="2100"
                  class="kt-input w-full text-foreground"
                />
              </label>
              <label class="flex flex-col gap-1.5 text-sm font-medium text-mono">
                Ordenar por
                <select
                  v-model="draft.sort_by"
                  name="sort_by"
                  class="kt-select w-full text-foreground"
                >
                  <option value="">Orden predeterminado</option>
                  <option v-for="(label, key) in sortFields" :key="key" :value="key">
                    {{ label }}
                  </option>
                </select>
              </label>
              <label class="flex flex-col gap-1.5 text-sm font-medium text-mono">
                Dirección
                <select
                  v-model="draft.sort_direction"
                  name="sort_direction"
                  class="kt-select w-full text-foreground"
                  :disabled="!draft.sort_by"
                >
                  <option value="asc">Ascendente</option>
                  <option value="desc">Descendente</option>
                </select>
              </label>
              <label class="flex flex-col gap-1.5 text-sm font-medium text-mono">
                Resultados por página
                <select
                  v-model="draft.per_page"
                  name="per_page"
                  class="kt-select w-full text-foreground"
                >
                  <option
                    :value="draft.per_page"
                    v-if="![15, 25, 50, 100].includes(draft.per_page)"
                  >
                    {{ draft.per_page }}
                  </option>
                  <option v-for="size in [15, 25, 50, 100]" :key="size" :value="size">
                    {{ size }}
                  </option>
                </select>
              </label>
            </div>
            <button class="kt-btn kt-btn-primary" type="submit">Aplicar filtros</button>
          </form>
        </details>
      </div>
    </section>

    <section class="kt-card min-w-0" aria-label="Resultados de proyectos" :aria-busy="loading">
      <div v-if="loading" class="kt-card-content text-sm text-muted-foreground" role="status">
        Cargando proyectos…
      </div>
      <div v-else-if="error" class="kt-card-content space-y-2" role="alert">
        <p class="text-sm text-destructive">
          {{ error.status === 403 ? 'No tienes permiso para consultar proyectos.' : error.message }}
        </p>
        <ul
          v-if="Object.keys(error.errors).length"
          class="list-disc space-y-1 ps-5 text-sm text-destructive"
        >
          <li v-for="(messages, field) in error.errors" :key="field">{{ messages.join(' ') }}</li>
        </ul>
        <button
          v-if="error.status !== 403"
          class="kt-btn kt-btn-sm kt-btn-outline"
          type="button"
          @click="loadProjects"
        >
          Reintentar
        </button>
      </div>
      <div
        v-else-if="!projects.length"
        class="kt-card-content text-sm text-muted-foreground"
        role="status"
      >
        {{
          hasFilters
            ? 'No hay proyectos que coincidan con los filtros.'
            : 'Aún no hay proyectos registrados.'
        }}
      </div>
      <template v-else>
        <div class="overflow-x-auto" role="region" aria-label="Tabla de proyectos" tabindex="0">
          <table class="kt-table">
            <thead>
              <tr>
                <th scope="col">Proyecto</th>
                <th scope="col">Institución</th>
                <th scope="col">Provincia principal</th>
                <th scope="col" class="text-end">Costo total</th>
                <th scope="col">Estado</th>
                <th scope="col">Publicación</th>
                <th v-if="canEdit" scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="project in projects" :key="project.id">
                <th scope="row" class="min-w-52 whitespace-normal px-4 py-2.5 text-start">
                  <RouterLink
                    class="break-words font-semibold text-mono underline underline-offset-2 hover:decoration-primary"
                    :to="{
                      name: 'investment.projects.show',
                      params: { projectId: project.id },
                      query: route.query,
                    }"
                  >
                    {{ project.short_name || project.name }}
                  </RouterLink>
                  <span
                    v-if="project.source_code"
                    class="mt-1 block text-xs text-muted-foreground"
                    >{{ project.source_code }}</span
                  >
                </th>
                <td class="min-w-32 whitespace-normal">{{ project.institution?.name ?? 'N/D' }}</td>
                <td class="min-w-28 whitespace-normal">
                  {{ project.main_province?.name ?? 'N/D' }}
                </td>
                <td class="whitespace-nowrap text-end tabular-nums">
                  {{ formatMoney(project.total_cost_bob) }}
                </td>
                <td><ProjectStatusBadge :status="project.project_status" /></td>
                <td>
                  <span
                    class="kt-badge kt-badge-outline"
                    :class="project.is_published ? 'kt-badge-success' : 'kt-badge-secondary'"
                    >{{ project.is_published ? 'Publicado' : 'Sin publicar' }}</span
                  >
                </td>
                <td v-if="canEdit">
                  <RouterLink
                    class="kt-btn kt-btn-sm kt-btn-outline"
                    :aria-label="'Editar ' + project.name"
                    :to="{
                      name: 'investment.projects.edit',
                      params: { projectId: project.id },
                      query: route.query,
                    }"
                    >Editar</RouterLink
                  >
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="kt-card-content">
          <TerritoryPagination :meta="meta" label="Paginación de proyectos" @page="changePage" />
        </div>
      </template>
    </section>
  </div>
</template>
