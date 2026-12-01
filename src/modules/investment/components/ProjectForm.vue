<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import { firstFieldError, getApiError, type ApiError } from '@/shared/api/errors'
import { useAuthStore } from '@/stores/auth'
import { budgetsApi, type BudgetInput } from '../api/budgets.api'
import { catalogsApi } from '../api/catalogs.api'
import { projectsApi } from '../api/projects.api'
import { sourcesApi } from '../api/sources.api'
import ProjectBudgets from './ProjectBudgets.vue'
import ProjectTerritoryFields from './ProjectTerritoryFields.vue'
import ProjectStatusBadge from './ProjectStatusBadge.vue'
import { strategicInstitution } from '../utils/institutions'
import { useInvestmentQuery } from '../composables/useInvestmentQuery'
import type { Project, ProjectPayload } from '../types/project.types'
import { normalizeMoney } from '../utils/money'
import { retainedInactiveTerritoryNames } from '../utils/territoryHistory'

const props = defineProps<{ project: Project | null }>()
const emit = defineEmits<{ saved: [project: Project, initialBudgetSaved: boolean]; cancel: [] }>()
const auth = useAuthStore()
const canSave = computed(() =>
  auth.hasPermission(props.project ? 'investment.projects.update' : 'investment.projects.create'),
)
const canReadCatalogs = computed(() => auth.hasPermission('investment.catalogs.view'))
const canReadSources = computed(() => auth.hasPermission('investment.sources.view'))
const canCreateBudget = computed(() => auth.hasPermission('investment.budgets.create'))

const edit = props.project
const draft = ref({
  institution_id: edit?.institution_id ?? null,
  name: edit?.name ?? '',
  source_code: edit?.source_code ?? '',
  short_name: edit?.short_name ?? '',
  executing_unit: edit?.executing_unit ?? '',
  sector_id: edit?.sector_id ?? null,
  strategic_axis_id: edit?.strategic_axis_id ?? null,
  intervention_type_id: edit?.intervention_type_id ?? null,
  cycle_phase: edit?.cycle_phase ?? '',
  project_condition: edit?.project_condition ?? null,
  condition_origin: edit?.condition_origin ?? null,
  original_status: edit?.original_status ?? '',
  project_status_id: edit?.project_status_id ?? null,
  territorial_scope: edit?.territorial_scope ?? '',
  total_cost_bob: edit?.total_cost_bob ?? '',
  funding_source: edit?.funding_source ?? '',
  primary_investment_source_id: edit?.primary_investment_source_id ?? null,
  source_reference: edit?.source_reference ?? '',
  source_year: edit?.source_year ?? null,
})
const territory = ref({
  mainProvinceId: edit?.main_province_id ?? null,
  provinceIds: edit?.provinces?.map((item) => item.id) ?? [],
  municipalityIds: edit?.municipalities?.map((item) => item.id) ?? [],
})
const generalFields = [
  { key: 'source_code', label: 'Código del proyecto', max: 50 },
  { key: 'name', label: 'Nombre completo' },
  { key: 'short_name', label: 'Nombre corto', max: 500 },
  { key: 'executing_unit', label: 'Unidad ejecutora', max: 200 },
] as const
const classification = [
  { key: 'sector_id', relation: 'sector', catalog: 'sectors', label: 'Sector' },
  {
    key: 'strategic_axis_id',
    relation: 'strategic_axis',
    catalog: 'strategic_axes',
    label: 'Eje estratégico',
  },
  {
    key: 'intervention_type_id',
    relation: 'intervention_type',
    catalog: 'intervention_types',
    label: 'Tipo de intervención',
  },
  {
    key: 'project_status_id',
    relation: 'project_status',
    catalog: 'project_statuses',
    label: 'Estado normalizado',
  },
] as const
const catalogs = useInvestmentQuery(
  (signal) => catalogsApi.selectors(signal),
  () => auth.currentUser?.id,
  () => canReadCatalogs.value,
)
const institutionKind = computed(() =>
  strategicInstitution(
    catalogs.data.value?.institutions.find(({ id }) => id === draft.value.institution_id) ??
      (edit?.institution_id === draft.value.institution_id ? edit?.institution : null),
  ),
)
const emphasizedClassification = computed(() =>
  institutionKind.value === 'GADLP'
    ? 'strategic_axis_id'
    : institutionKind.value === 'ABC'
      ? 'intervention_type_id'
      : null,
)
const selectedStatus = computed(
  () =>
    catalogs.data.value?.project_statuses.find(({ id }) => id === draft.value.project_status_id) ??
    (edit?.project_status_id === draft.value.project_status_id ? edit?.project_status : null),
)
const sourceText = ref('')
const appliedSourceSearch = ref('')
const sourcePage = ref(1)
const sources = useInvestmentQuery(
  (signal) =>
    sourcesApi.list(
      {
        institution_id: draft.value.institution_id ?? undefined,
        search: appliedSourceSearch.value || undefined,
        page: sourcePage.value,
        per_page: 15,
      },
      signal,
    ),
  () => [draft.value.institution_id, sourcePage.value, appliedSourceSearch.value],
  () => canReadSources.value && draft.value.institution_id !== null,
)
const selectedSource = shallowRef(
  edit?.primary_investment_source_id != null
    ? {
        id: edit.primary_investment_source_id,
        title: edit.primary_investment_source?.title,
        institutionId: edit.primary_investment_source?.institution_id ?? edit.institution_id,
      }
    : null,
)
const compatibleSources = computed(() =>
  (sources.data.value?.data ?? []).filter(
    (item) => item.institution_id === draft.value.institution_id,
  ),
)
const busy = ref(false)
const committed = ref(false)
const initialBudget = shallowRef<BudgetInput | null>(null)
const createdProject = shallowRef<Project | null>(null)
const budgetError = shallowRef<ApiError | null>(null)
const error = ref<ApiError | null>(null)
const formElement = ref<HTMLFormElement>()
const createdProjectHeading = ref<HTMLElement>()
const fieldError = (name: string) => firstFieldError(error.value?.errors ?? {}, name)
const selectorsDisabled = computed(
  () => !canReadCatalogs.value || catalogs.loading.value || Boolean(catalogs.error.value),
)

function sourceChanged(id: number | null) {
  if (selectedSource.value?.id === id) return
  const record = compatibleSources.value.find((item) => item.id === id)
  selectedSource.value = record
    ? { id: record.id, title: record.title, institutionId: record.institution_id }
    : null
}
function searchSources() {
  sourcePage.value = 1
  appliedSourceSearch.value = sourceText.value.trim()
}
function institutionChanged() {
  sourceText.value = ''
  sourcePage.value = 1
  appliedSourceSearch.value = ''
  if (initialBudget.value?.investment_source_id != null) {
    initialBudget.value = { ...initialBudget.value, investment_source_id: null }
  }
}
const sourceFromAnotherInstitution = computed(
  () =>
    draft.value.primary_investment_source_id !== null &&
    selectedSource.value?.institutionId !== draft.value.institution_id,
)

function snapshot() {
  return JSON.stringify([draft.value, territory.value, initialBudget.value])
}
const initial = snapshot()
const dirty = computed(() => !committed.value && snapshot() !== initial)
function allowLeave() {
  return (
    committed.value ||
    (!busy.value &&
      (!dirty.value ||
        window.confirm(
          createdProject.value
            ? 'El proyecto ya se registró. ¿Salir sin completar el presupuesto inicial?'
            : '¿Descartar los cambios del proyecto?',
        )))
  )
}
onBeforeRouteLeave((to) => (to.name === 'login' && !auth.isAuthenticated) || allowLeave())
onBeforeRouteUpdate(
  (to, from) =>
    (to.name === from.name && to.params.projectId === from.params.projectId) || allowLeave(),
)
function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value || busy.value) event.preventDefault()
}
window.addEventListener('beforeunload', beforeUnload)
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))

const nullable = (value: string) => value.trim() || null
const uniqueSorted = (ids: number[]) => [...new Set(ids)].sort((a, b) => a - b)

function payload(institutionId: number, totalCost: string | null): ProjectPayload {
  const values = draft.value
  return {
    institution_id: institutionId,
    name: values.name.trim(),
    source_code: nullable(values.source_code),
    short_name: nullable(values.short_name),
    executing_unit: nullable(values.executing_unit),
    sector_id: values.sector_id,
    strategic_axis_id: values.strategic_axis_id,
    intervention_type_id: values.intervention_type_id,
    cycle_phase: nullable(values.cycle_phase),
    project_condition: values.project_condition,
    condition_origin: values.condition_origin,
    original_status: nullable(values.original_status),
    project_status_id: values.project_status_id,
    main_province_id: territory.value.mainProvinceId,
    province_ids: uniqueSorted(territory.value.provinceIds),
    municipality_ids: uniqueSorted(territory.value.municipalityIds),
    territorial_scope: nullable(values.territorial_scope),
    total_cost_bob: totalCost,
    funding_source: nullable(values.funding_source),
    primary_investment_source_id: values.primary_investment_source_id,
    source_reference: nullable(values.source_reference),
    source_year: values.source_year || null,
  }
}
const originalPayload = edit ? payload(edit.institution_id, edit.total_cost_bob) : null
const historyWarnings = computed(() => {
  const provinces = retainedInactiveTerritoryNames(edit?.provinces, territory.value.provinceIds)
  const municipalities = retainedInactiveTerritoryNames(
    edit?.municipalities,
    territory.value.municipalityIds,
  )
  return {
    province_ids: provinces.length
      ? 'Para modificar las provincias beneficiadas, quita explícitamente las inactivas o conserva la lista original. Todavía están seleccionadas ' +
        provinces.join(', ') +
        '.'
      : '',
    municipality_ids: municipalities.length
      ? 'Para modificar los municipios beneficiados, quita explícitamente los inactivos o conserva la lista original. Todavía están seleccionados ' +
        municipalities.join(', ') +
        '.'
      : '',
  }
})

async function focusError() {
  await nextTick()
  const item = formElement.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
  const section = item?.closest('details')
  if (section) section.open = true
  item?.focus()
}
function invalid(field: string, message: string) {
  error.value = { status: null, message, errors: { [field]: [message] } }
  void focusError()
}
function finish(project: Project, initialBudgetSaved = false) {
  committed.value = true
  emit('saved', project, initialBudgetSaved)
}

async function saveInitialBudget(project: Project, input: BudgetInput) {
  budgetError.value = null
  if (!canCreateBudget.value) {
    budgetError.value = {
      status: 403,
      message: 'Tu cuenta no tiene permiso para registrar presupuestos.',
      errors: {},
    }
    return
  }
  try {
    await budgetsApi.create(project.id, input)
    finish(project, true)
  } catch (failure) {
    budgetError.value = getApiError(failure)
  }
}

async function retryInitialBudget() {
  const project = createdProject.value
  const input = initialBudget.value
  if (!project || !input || busy.value || !canCreateBudget.value) return
  busy.value = true
  try {
    await saveInitialBudget(project, input)
  } finally {
    busy.value = false
  }
}

async function save() {
  if (!canSave.value || busy.value || createdProject.value) return
  const institutionId = draft.value.institution_id
  if (!institutionId) return invalid('institution_id', 'Selecciona la institución responsable.')
  if (!draft.value.name.trim()) return invalid('name', 'Ingresa el nombre del proyecto.')
  if (sourceFromAnotherInstitution.value) {
    return invalid(
      'primary_investment_source_id',
      'Selecciona una fuente de la nueva institución o retira la anterior.',
    )
  }
  const retainedConflict = Object.entries(historyWarnings.value).find(([, message]) => message)
  if (retainedConflict) return invalid(...retainedConflict)

  let totalCost: string | null
  try {
    totalCost = normalizeMoney(draft.value.total_cost_bob)
  } catch (failure) {
    return invalid('total_cost_bob', getApiError(failure).message)
  }
  const input = payload(institutionId, totalCost)
  error.value = null
  busy.value = true
  try {
    let result: Project
    if (edit && originalPayload) {
      const changes = Object.fromEntries(
        Object.entries(input).filter(
          ([field, value]) =>
            JSON.stringify(originalPayload[field as keyof ProjectPayload]) !==
            JSON.stringify(value),
        ),
      ) as Partial<ProjectPayload>
      result = Object.keys(changes).length ? await projectsApi.update(edit.id, changes) : edit
    } else {
      result = await projectsApi.create(input)
      if (initialBudget.value) {
        createdProject.value = result
        void nextTick(() => createdProjectHeading.value?.focus())
        await saveInitialBudget(result, initialBudget.value)
        return
      }
    }
    finish(result)
  } catch (failure) {
    error.value = getApiError(failure)
  } finally {
    busy.value = false
  }
  if (error.value) await focusError()
}
</script>

<template>
  <section v-if="createdProject" class="kt-card min-w-0" aria-labelledby="created-project-heading">
    <header class="kt-card-header">
      <h2
        id="created-project-heading"
        ref="createdProjectHeading"
        tabindex="-1"
        class="kt-card-title"
      >
        Proyecto registrado
      </h2>
    </header>
    <div class="kt-card-content space-y-4">
      <p v-if="busy" role="status" class="text-sm text-muted-foreground">
        Registrando el presupuesto inicial…
      </p>
      <div
        v-else-if="budgetError"
        class="space-y-1 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        role="alert"
      >
        <p class="font-medium">No se pudo registrar el presupuesto inicial.</p>
        <p>{{ budgetError.message }}</p>
        <ul v-if="Object.keys(budgetError.errors).length" class="list-disc ps-5">
          <li v-for="(messages, field) in budgetError.errors" :key="field">
            {{ messages.join(' ') }}
          </li>
        </ul>
      </div>
      <ProjectBudgets
        v-model:initial-budget="initialBudget"
        :institution-id="createdProject.institution_id"
        :disabled="busy"
        embedded
      />
      <div class="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          class="kt-btn kt-btn-outline"
          :disabled="busy"
          @click="finish(createdProject)"
        >
          Finalizar registro
        </button>
        <button
          v-if="canCreateBudget"
          type="button"
          class="kt-btn kt-btn-primary"
          :disabled="busy || !initialBudget"
          @click="retryInitialBudget"
        >
          Reintentar presupuesto
        </button>
      </div>
    </div>
  </section>
  <form v-else ref="formElement" class="space-y-4" autocomplete="off" @submit.prevent="save">
    <p v-if="busy" role="status" class="sr-only">Guardando…</p>
    <fieldset :disabled="busy" class="min-w-0 space-y-4">
      <p
        v-if="error"
        class="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        role="alert"
      >
        {{ error.message }}
      </p>
      <div
        v-if="catalogs.error.value"
        role="alert"
        class="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
      >
        {{ catalogs.error.value.message }}
        <button type="button" class="kt-btn kt-btn-sm kt-btn-outline ms-2" @click="catalogs.reload">
          Reintentar catálogos
        </button>
      </div>

      <section class="kt-card min-w-0">
        <header class="kt-card-header"><h2 class="kt-card-title">Información general</h2></header>
        <div class="kt-card-content grid gap-x-5 gap-y-3 md:grid-cols-2">
          <label class="block space-y-1.5 text-sm font-medium text-mono md:col-span-2">
            <span>Institución responsable</span>
            <select
              v-model="draft.institution_id"
              name="institution_id"
              class="kt-select w-full text-foreground md:max-w-lg"
              required
              :disabled="selectorsDisabled"
              :aria-invalid="Boolean(fieldError('institution_id'))"
              @change="institutionChanged"
            >
              <option :value="null" disabled>
                {{
                  catalogs.loading.value ? 'Cargando instituciones…' : 'Selecciona una institución'
                }}
              </option>
              <option
                v-if="
                  project &&
                  !catalogs.data.value?.institutions.some(
                    (item) => item.id === project?.institution_id,
                  )
                "
                :value="project.institution_id"
              >
                {{ project.institution?.name ?? 'Registro #' + project.institution_id }}
                (institución actual)
              </option>
              <option
                v-for="item in catalogs.data.value?.institutions ?? []"
                :key="item.id"
                :value="item.id"
              >
                {{ item.name }}
              </option>
            </select>
            <span v-if="fieldError('institution_id')" class="block text-destructive">{{
              fieldError('institution_id')
            }}</span>
          </label>
          <label
            v-for="field in generalFields"
            :key="field.key"
            class="block space-y-1.5 text-sm font-medium text-mono"
            :class="field.key === 'name' ? 'md:col-span-2' : ''"
          >
            <span>{{ field.label }}</span>
            <textarea
              v-if="field.key === 'name'"
              v-model="draft.name"
              name="name"
              rows="2"
              required
              :aria-invalid="Boolean(fieldError('name'))"
              class="kt-textarea w-full text-foreground"
            />
            <input
              v-else
              v-model="draft[field.key]"
              :name="field.key"
              :maxlength="field.max"
              :aria-invalid="Boolean(fieldError(field.key))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError(field.key)" class="block text-destructive">{{
              fieldError(field.key)
            }}</span>
          </label>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Año de origen</span>
            <input
              v-model.number="draft.source_year"
              name="source_year"
              type="number"
              min="1900"
              max="2100"
              :aria-invalid="Boolean(fieldError('source_year'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('source_year')" class="block text-destructive">{{
              fieldError('source_year')
            }}</span>
          </label>
        </div>
      </section>

      <section class="kt-card min-w-0">
        <header class="kt-card-header"><h2 class="kt-card-title">Clasificación</h2></header>
        <div class="kt-card-content grid gap-x-5 gap-y-3 md:grid-cols-2">
          <label
            v-for="field in classification"
            :key="field.key"
            class="block min-w-0 space-y-1.5 text-sm font-medium text-mono"
            :class="{ 'border-s-2 border-primary ps-3': field.key === emphasizedClassification }"
          >
            <span>{{ field.label }}</span>
            <select
              v-model="draft[field.key]"
              :name="field.key"
              class="kt-select w-full text-foreground"
              :disabled="selectorsDisabled"
              :aria-invalid="Boolean(fieldError(field.key))"
            >
              <option :value="null">Sin especificar</option>
              <option
                v-if="
                  project?.[field.key] != null &&
                  !catalogs.data.value?.[field.catalog].some(
                    (item) => item.id === project?.[field.key],
                  )
                "
                :value="project[field.key]"
              >
                {{ project[field.relation]?.name ?? 'Registro #' + project[field.key] }} (opción
                actual)
              </option>
              <option
                v-for="item in catalogs.data.value?.[field.catalog] ?? []"
                :key="item.id"
                :value="item.id"
              >
                {{ item.name }}
              </option>
            </select>
            <span
              v-if="field.key === emphasizedClassification"
              class="block text-xs text-muted-foreground"
            >
              Clasificación destacada para {{ institutionKind }}.
            </span>
            <span
              v-if="field.key === 'project_status_id' && selectedStatus"
              class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
            >
              Semáforo <ProjectStatusBadge :status="selectedStatus" />
            </span>
            <span v-if="fieldError(field.key)" class="block text-destructive">{{
              fieldError(field.key)
            }}</span>
          </label>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Fase del ciclo</span>
            <input
              v-model="draft.cycle_phase"
              name="cycle_phase"
              maxlength="50"
              :aria-invalid="Boolean(fieldError('cycle_phase'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('cycle_phase')" class="block text-destructive">{{
              fieldError('cycle_phase')
            }}</span>
          </label>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Condición</span>
            <select
              v-model="draft.project_condition"
              name="project_condition"
              :aria-invalid="Boolean(fieldError('project_condition'))"
              class="kt-select w-full text-foreground"
            >
              <option :value="null">Sin especificar</option>
              <option value="new">Nuevo</option>
              <option value="continuing">De continuidad</option>
            </select>
            <span v-if="fieldError('project_condition')" class="block text-destructive">{{
              fieldError('project_condition')
            }}</span>
          </label>
        </div>
      </section>

      <section class="kt-card min-w-0">
        <header class="kt-card-header"><h2 class="kt-card-title">Cobertura territorial</h2></header>
        <div class="kt-card-content space-y-4">
          <ProjectTerritoryFields
            v-model="territory"
            :main-province="project?.main_province"
            :initial-provinces="project?.provinces"
            :initial-municipalities="project?.municipalities"
            :errors="error?.errors ?? {}"
            :history-warnings="historyWarnings"
          />
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Alcance territorial</span>
            <input
              v-model="draft.territorial_scope"
              name="territorial_scope"
              maxlength="100"
              :aria-invalid="Boolean(fieldError('territorial_scope'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('territorial_scope')" class="block text-destructive">{{
              fieldError('territorial_scope')
            }}</span>
          </label>
        </div>
      </section>

      <section class="kt-card min-w-0">
        <header class="kt-card-header">
          <h2 class="kt-card-title">Información financiera</h2>
        </header>
        <div class="kt-card-content grid gap-x-5 gap-y-3 md:grid-cols-2">
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Costo total del proyecto (Bs)</span>
            <input
              v-model="draft.total_cost_bob"
              name="total_cost_bob"
              inputmode="decimal"
              :aria-invalid="Boolean(fieldError('total_cost_bob'))"
              class="kt-input w-full tabular-nums text-foreground"
            />
            <span v-if="fieldError('total_cost_bob')" class="block text-destructive">{{
              fieldError('total_cost_bob')
            }}</span>
          </label>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Fuente de financiamiento</span>
            <input
              v-model="draft.funding_source"
              name="funding_source"
              maxlength="255"
              :aria-invalid="Boolean(fieldError('funding_source'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('funding_source')" class="block text-destructive">{{
              fieldError('funding_source')
            }}</span>
          </label>
          <ProjectBudgets
            v-if="!edit || draft.institution_id === edit.institution_id"
            v-model:initial-budget="initialBudget"
            :project-id="edit?.id"
            :institution-id="edit?.institution_id ?? draft.institution_id"
            class="md:col-span-2"
            embedded
          />
          <p
            v-else-if="
              auth.hasAnyPermission('investment.budgets.view', 'investment.budgets.create')
            "
            class="text-sm text-muted-foreground md:col-span-2"
            role="status"
          >
            Guarda el cambio de institución para gestionar los presupuestos.
          </p>
        </div>
      </section>

      <details class="kt-card min-w-0">
        <summary
          class="kt-card-header cursor-pointer gap-2 font-semibold text-mono focus-visible:outline-2 focus-visible:outline-primary"
        >
          Información documental y avanzada
          <i class="ki-filled ki-down text-xs text-muted-foreground" aria-hidden="true" />
        </summary>
        <div class="kt-card-content grid gap-x-5 gap-y-3 md:grid-cols-2">
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Origen de la condición</span>
            <select
              v-model="draft.condition_origin"
              name="condition_origin"
              :aria-invalid="Boolean(fieldError('condition_origin'))"
              class="kt-select w-full text-foreground"
            >
              <option :value="null">Sin especificar</option>
              <option value="declared">Declarada</option>
              <option value="inferred">Inferida</option>
            </select>
            <span v-if="fieldError('condition_origin')" class="block text-destructive">{{
              fieldError('condition_origin')
            }}</span>
          </label>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Estado según la fuente</span>
            <input
              v-model="draft.original_status"
              name="original_status"
              :aria-invalid="Boolean(fieldError('original_status'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('original_status')" class="block text-destructive">{{
              fieldError('original_status')
            }}</span>
          </label>
          <div class="min-w-0 space-y-3 md:col-span-2">
            <div
              v-if="canReadSources && draft.institution_id"
              class="flex flex-wrap items-end gap-2"
            >
              <label class="min-w-0 grow space-y-1.5 text-sm font-medium text-mono">
                <span>Buscar fuente de la institución</span>
                <input
                  v-model="sourceText"
                  type="search"
                  maxlength="150"
                  class="kt-input w-full text-foreground"
                  @keydown.enter.prevent="searchSources"
                />
              </label>
              <button type="button" class="kt-btn kt-btn-outline" @click="searchSources">
                Buscar fuentes
              </button>
            </div>
            <label class="block space-y-1.5 text-sm font-medium text-mono">
              <span>Fuente de información principal</span>
              <select
                v-model="draft.primary_investment_source_id"
                name="primary_investment_source_id"
                :aria-invalid="Boolean(fieldError('primary_investment_source_id'))"
                class="kt-select w-full text-foreground"
                :disabled="
                  !draft.institution_id ||
                  (!canReadSources && draft.primary_investment_source_id === null)
                "
                @change="sourceChanged(draft.primary_investment_source_id)"
              >
                <option :value="null">Sin fuente vinculada</option>
                <option
                  v-if="
                    draft.primary_investment_source_id !== null &&
                    !compatibleSources.some(
                      (item) => item.id === draft.primary_investment_source_id,
                    )
                  "
                  :value="draft.primary_investment_source_id"
                >
                  {{ selectedSource?.title ?? 'Fuente #' + draft.primary_investment_source_id }}
                </option>
                <option v-for="item in compatibleSources" :key="item.id" :value="item.id">
                  {{ item.title }}
                </option>
              </select>
              <span
                v-if="fieldError('primary_investment_source_id')"
                class="block text-destructive"
                >{{ fieldError('primary_investment_source_id') }}</span
              >
            </label>
            <p v-if="sourceFromAnotherInstitution" role="status" class="text-sm text-mono">
              La fuente pertenece a otra institución. Selecciona una fuente compatible o
              desvincúlala.
            </p>
            <p v-if="sources.loading.value" role="status" class="text-sm text-muted-foreground">
              Cargando fuentes…
            </p>
            <p v-else-if="sources.error.value" role="alert" class="text-sm text-destructive">
              {{ sources.error.value.message }}
              <button
                type="button"
                class="kt-btn kt-btn-sm kt-btn-outline ms-2"
                @click="sources.reload"
              >
                Reintentar fuentes
              </button>
            </p>
            <TerritoryPagination
              :meta="sources.data.value?.meta ?? null"
              label="Paginación de fuentes disponibles"
              @page="sourcePage = $event"
            />
          </div>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Referencia de la fuente</span>
            <textarea
              v-model="draft.source_reference"
              name="source_reference"
              rows="2"
              :aria-invalid="Boolean(fieldError('source_reference'))"
              class="kt-textarea w-full text-foreground"
            />
            <span v-if="fieldError('source_reference')" class="block text-destructive">{{
              fieldError('source_reference')
            }}</span>
          </label>
        </div>
      </details>

      <div class="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          class="kt-btn kt-btn-outline"
          :disabled="busy"
          @click="emit('cancel')"
        >
          Cancelar
        </button>
        <button type="submit" class="kt-btn kt-btn-primary" :disabled="busy || !canSave">
          {{ busy ? 'Guardando…' : project ? 'Guardar cambios' : 'Registrar proyecto' }}
        </button>
      </div>
    </fieldset>
  </form>
</template>
