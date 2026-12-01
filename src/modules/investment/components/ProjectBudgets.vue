<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import FormDialog from '@/components/ui/FormDialog.vue'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import { firstFieldError, getApiError, type ApiError } from '@/shared/api/errors'
import { useAuthStore } from '@/stores/auth'
import {
  budgetsApi,
  type Budget,
  type BudgetAvailability,
  type BudgetInput,
  type RevisionInput,
} from '../api/budgets.api'
import { sourcesApi } from '../api/sources.api'
import { useInvestmentQuery } from '../composables/useInvestmentQuery'
import { formatMoney, normalizeMoney } from '../utils/money'

const props = defineProps<{
  projectId?: number
  institutionId: number | null
  embedded?: boolean
  disabled?: boolean
}>()
const initialBudget = defineModel<BudgetInput | null>('initialBudget', { default: null })
const auth = useAuthStore()
const canRead = computed(() => auth.hasPermission('investment.budgets.view'))
const canCreate = computed(() => auth.hasPermission('investment.budgets.create'))
const canRevise = computed(() => auth.hasPermission('investment.budgets.revise'))
const canReadSources = computed(() => auth.hasPermission('investment.sources.view'))

const budgetPage = ref(1)
const revisionPage = ref(1)
const selectedId = ref<number | null>(null)
const budgets = useInvestmentQuery(
  (signal) => budgetsApi.list(props.projectId!, budgetPage.value, signal),
  () => [props.projectId, budgetPage.value],
  () => canRead.value && props.projectId !== undefined,
)
const selected = useInvestmentQuery(
  (signal) => budgetsApi.show(props.projectId!, selectedId.value!, signal),
  () => [props.projectId, selectedId.value],
  () => canRead.value && props.projectId !== undefined && selectedId.value !== null,
)
const revisions = useInvestmentQuery(
  (signal) => budgetsApi.revisions(props.projectId!, selectedId.value!, revisionPage.value, signal),
  () => [props.projectId, selectedId.value, revisionPage.value],
  () => canRead.value && props.projectId !== undefined && selectedId.value !== null,
)
const availability: Record<BudgetAvailability, string> = {
  reported: 'Informado',
  not_available: 'No disponible',
}
const modal = ref<'create' | 'revise' | null>(null)
const sourceText = ref('')
const sourceSearch = ref('')
const sourcePage = ref(1)
const sources = useInvestmentQuery(
  (signal) =>
    sourcesApi.list(
      {
        institution_id: props.institutionId ?? undefined,
        search: sourceSearch.value || undefined,
        page: sourcePage.value,
      },
      signal,
    ),
  () => [props.institutionId, sourceSearch.value, sourcePage.value],
  () => canReadSources.value && props.institutionId !== null && modal.value !== null,
)
const original = ref<Budget | null>(null)
const sourceName = ref('')
const draft = ref({
  fiscal_year: '',
  availability_status: 'reported' as BudgetAvailability,
  amount_bob: '',
  investment_source_id: null as number | null,
  source_reference: '',
  funding_source: '',
  verified_at: '',
  notes: '',
  effective_date: '',
  reason: '',
})
const initial = ref('')
const dirty = computed(() => JSON.stringify(draft.value) !== initial.value)
const busy = ref(false)
const failure = ref<ApiError | null>(null)
const success = ref('')
const formElement = ref<HTMLFormElement>()
const budgetDetail = ref<HTMLElement>()
const canSave = computed(
  () =>
    !props.disabled &&
    (modal.value === 'create' ? canCreate.value && props.institutionId !== null : canRevise.value),
)
const fieldError = (name: string) => firstFieldError(failure.value?.errors ?? {}, name)
const nullable = (value: string) => value.trim() || null

function details(id: number) {
  revisionPage.value = 1
  selectedId.value = id
  void nextTick(() => budgetDetail.value?.focus())
}

function start(kind: 'create' | 'revise', budget: Budget | null = null) {
  if (props.disabled || props.institutionId === null) return
  if (kind === 'create' ? !canCreate.value : !canRevise.value || !budget) return
  const pending = props.projectId === undefined ? initialBudget.value : null
  const values = budget ?? pending
  original.value = budget
  sourceText.value = ''
  sourceSearch.value = ''
  sourcePage.value = 1
  sourceName.value = budget?.investment_source?.title ?? ''
  draft.value = {
    fiscal_year: values ? String(values.fiscal_year) : '',
    availability_status: values?.availability_status ?? 'reported',
    amount_bob: values?.amount_bob ?? '',
    investment_source_id: values?.investment_source_id ?? null,
    source_reference: values?.source_reference ?? '',
    funding_source: values?.funding_source ?? '',
    verified_at: pending?.verified_at ?? '',
    notes: pending?.notes ?? '',
    effective_date: '',
    reason: '',
  }
  initial.value = JSON.stringify(draft.value)
  failure.value = null
  modal.value = kind
}

function searchSources() {
  sourcePage.value = 1
  sourceSearch.value = sourceText.value.trim()
}
function sourceChanged() {
  const item = sources.data.value?.data.find(
    (source) => source.id === draft.value.investment_source_id,
  )
  if (item) sourceName.value = item.title
}

function allowLeave() {
  return (
    !busy.value &&
    (!modal.value || !dirty.value || window.confirm('¿Descartar los cambios del presupuesto?'))
  )
}
onBeforeRouteLeave((to) => (to.name === 'login' && !auth.isAuthenticated) || allowLeave())
onBeforeRouteUpdate((to, from) => to.params.projectId === from.params.projectId || allowLeave())
function beforeUnload(event: BeforeUnloadEvent) {
  if (modal.value && (dirty.value || busy.value)) event.preventDefault()
}
window.addEventListener('beforeunload', beforeUnload)
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))

async function focusError() {
  await nextTick()
  formElement.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}
function invalid(field: string, message: string) {
  failure.value = { status: null, message, errors: { [field]: [message] } }
  return focusError()
}

async function save() {
  const kind = modal.value
  if (!kind || busy.value || !canSave.value) return
  const form = draft.value
  const year = Number(form.fiscal_year)
  if (kind === 'create' && (!Number.isInteger(year) || year < 1900 || year > 2100)) {
    return invalid('fiscal_year', 'Ingresa una gestión entre 1900 y 2100.')
  }
  let amount: string | null
  try {
    amount = form.availability_status === 'reported' ? normalizeMoney(form.amount_bob) : null
    if (form.availability_status === 'reported' && amount === null) {
      return invalid('amount_bob', 'Ingresa el importe informado. Puedes registrar cero.')
    }
  } catch (error) {
    return invalid('amount_bob', getApiError(error).message)
  }

  const sourceReference = nullable(form.source_reference)
  const fundingSource = nullable(form.funding_source)
  const sourceId = form.investment_source_id
  const projectId = props.projectId
  const budget = original.value
  const input: BudgetInput = {
    fiscal_year: year,
    availability_status: form.availability_status,
    amount_bob: amount,
    investment_source_id: sourceId,
    source_reference: sourceReference,
    funding_source: fundingSource,
    verified_at: nullable(form.verified_at),
    notes: nullable(form.notes),
  }
  if (projectId === undefined) {
    initialBudget.value = input
    modal.value = null
    return
  }

  busy.value = true
  failure.value = null
  try {
    if (kind === 'revise' && budget) {
      const input: RevisionInput = {
        availability_status: form.availability_status,
        amount_bob: amount,
        effective_date: nullable(form.effective_date),
        reason: nullable(form.reason),
      }
      if (budget.investment_source_id !== sourceId) input.investment_source_id = sourceId
      if (budget.source_reference !== sourceReference) input.source_reference = sourceReference
      if (budget.funding_source !== fundingSource) input.funding_source = fundingSource

      const result = await budgetsApi.revise(projectId, budget.id, input)
      const changed = result.revisions_count !== budget.revisions_count
      success.value = changed
        ? 'El presupuesto refleja los valores enviados. Consulta el historial.'
        : 'El presupuesto ya tenía estos valores.'
      const lastPage = Math.max(
        1,
        Math.ceil((result.revisions_count ?? 0) / (revisions.data.value?.meta.per_page ?? 15)),
      )
      if (changed && revisionPage.value !== lastPage) revisionPage.value = lastPage
      else await revisions.reload()
      await selected.reload()
    } else {
      const result = await budgetsApi.create(projectId, input)
      success.value = 'Se registró el presupuesto.'
      if (canRead.value) details(result.id)
    }
    modal.value = null
    await budgets.reload()
  } catch (error) {
    failure.value = getApiError(error)
  } finally {
    busy.value = false
  }
  if (failure.value) await focusError()
}
</script>

<template>
  <section
    v-if="canCreate || (projectId !== undefined && canRead)"
    id="presupuestos"
    v-bind="$attrs"
    class="min-w-0 scroll-mt-16"
    :class="embedded ? 'space-y-3 border-t border-border pt-4' : 'kt-card'"
    aria-labelledby="investment-budgets-heading"
  >
    <header
      :class="
        embedded
          ? 'flex flex-wrap items-center justify-between gap-3'
          : 'kt-card-header flex-wrap gap-3'
      "
    >
      <component
        :is="embedded ? 'h3' : 'h2'"
        id="investment-budgets-heading"
        :class="embedded ? 'text-sm font-semibold text-mono' : 'kt-card-title'"
      >
        Presupuestos por gestión
      </component>
      <button
        v-if="canCreate"
        type="button"
        class="kt-btn kt-btn-primary"
        :disabled="disabled || institutionId === null"
        @click="start('create')"
      >
        {{
          projectId !== undefined
            ? 'Registrar presupuesto'
            : initialBudget
              ? 'Editar presupuesto inicial'
              : 'Preparar presupuesto inicial'
        }}
      </button>
    </header>
    <div class="space-y-4" :class="{ 'kt-card-content': !embedded }">
      <p v-if="success" role="status" class="rounded-lg bg-success/10 p-3 text-sm text-foreground">
        {{ success }}
      </p>
      <div v-if="projectId === undefined" class="space-y-2">
        <div
          v-if="initialBudget"
          class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"
        >
          <p>
            <span class="font-medium">Gestión {{ initialBudget.fiscal_year }}</span>
            <span class="ms-2 whitespace-nowrap tabular-nums">{{
              formatMoney(initialBudget.amount_bob)
            }}</span>
            <span class="ms-2 text-muted-foreground">{{
              availability[initialBudget.availability_status]
            }}</span>
          </p>
          <button
            type="button"
            class="kt-btn kt-btn-sm kt-btn-outline"
            :disabled="disabled"
            @click="initialBudget = null"
          >
            Quitar presupuesto inicial
          </button>
        </div>
        <p v-else class="text-sm text-muted-foreground">
          {{
            institutionId === null
              ? 'Selecciona una institución para preparar un presupuesto inicial.'
              : 'Puedes preparar los datos del presupuesto inicial.'
          }}
        </p>
      </div>
      <p v-else-if="budgets.loading.value" role="status" class="text-sm text-muted-foreground">
        Cargando presupuestos…
      </p>
      <div v-else-if="budgets.error.value" class="space-y-2 text-sm text-destructive" role="alert">
        <p>{{ budgets.error.value.message }}</p>
        <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="budgets.reload">
          Reintentar presupuestos
        </button>
      </div>
      <p
        v-else-if="canRead && !budgets.data.value?.data.length"
        class="text-sm text-muted-foreground"
        role="status"
      >
        Aún no hay presupuestos registrados.
      </p>
      <template v-else-if="budgets.data.value">
        <div role="region" aria-label="Tabla de presupuestos" tabindex="0" class="overflow-x-auto">
          <table class="kt-table">
            <thead>
              <tr>
                <th scope="col">Gestión</th>
                <th scope="col">Disponibilidad</th>
                <th scope="col" class="text-end">Presupuesto</th>
                <th scope="col">Revisiones</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="budget in budgets.data.value.data"
                :key="budget.id"
                :class="{ 'bg-secondary/50': selectedId === budget.id }"
              >
                <th scope="row" class="px-4 py-2.5 text-start">
                  <button
                    type="button"
                    class="font-medium text-mono underline underline-offset-2"
                    :aria-label="'Ver presupuesto ' + budget.fiscal_year"
                    @click="details(budget.id)"
                  >
                    {{ budget.fiscal_year }}
                  </button>
                </th>
                <td>{{ availability[budget.availability_status] }}</td>
                <td class="whitespace-nowrap text-end tabular-nums">
                  {{ formatMoney(budget.amount_bob) }}
                </td>
                <td class="tabular-nums">{{ budget.revisions_count ?? 'N/D' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <TerritoryPagination
          :meta="budgets.data.value.meta"
          label="Paginación de presupuestos"
          @page="budgetPage = $event"
        />
      </template>

      <section
        v-if="selectedId !== null"
        ref="budgetDetail"
        tabindex="-1"
        class="min-w-0 space-y-4 border-t border-border pt-4"
        aria-label="Detalle presupuestario"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-semibold text-mono">
            {{
              selected.data.value
                ? 'Presupuesto ' + selected.data.value.fiscal_year
                : 'Detalle del presupuesto'
            }}
          </h3>
          <div class="flex flex-wrap gap-2">
            <button
              v-if="canRevise && selected.data.value"
              type="button"
              class="kt-btn kt-btn-primary"
              @click="start('revise', selected.data.value)"
            >
              Registrar revisión
            </button>
            <button type="button" class="kt-btn kt-btn-outline" @click="selectedId = null">
              Cerrar detalle
            </button>
          </div>
        </div>
        <p v-if="selected.loading.value" role="status" class="text-sm text-muted-foreground">
          Cargando detalle…
        </p>
        <div
          v-else-if="selected.error.value"
          role="alert"
          class="space-y-2 text-sm text-destructive"
        >
          <p>{{ selected.error.value.message }}</p>
          <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="selected.reload">
            Reintentar detalle
          </button>
        </div>
        <dl
          v-else-if="selected.data.value"
          class="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-3"
        >
          <div class="min-w-0">
            <dt class="text-muted-foreground">Importe vigente</dt>
            <dd class="font-medium tabular-nums">
              {{ formatMoney(selected.data.value.amount_bob) }}
            </dd>
          </div>
          <div class="min-w-0">
            <dt class="text-muted-foreground">Disponibilidad</dt>
            <dd>{{ availability[selected.data.value.availability_status] }}</dd>
          </div>
          <div class="min-w-0">
            <dt class="text-muted-foreground">Fuente documental</dt>
            <dd class="break-words">{{ selected.data.value.investment_source?.title ?? 'N/D' }}</dd>
          </div>
          <div class="min-w-0">
            <dt class="text-muted-foreground">Referencia</dt>
            <dd class="whitespace-pre-line break-words">
              {{ selected.data.value.source_reference ?? 'N/D' }}
            </dd>
          </div>
          <div class="min-w-0">
            <dt class="text-muted-foreground">Fuente de financiamiento</dt>
            <dd class="break-words">{{ selected.data.value.funding_source ?? 'N/D' }}</dd>
          </div>
          <div class="min-w-0">
            <dt class="text-muted-foreground">Fecha de verificación</dt>
            <dd>{{ selected.data.value.verified_at?.slice(0, 10) ?? 'N/D' }}</dd>
          </div>
          <div v-if="selected.data.value.notes" class="min-w-0 sm:col-span-2">
            <dt class="text-muted-foreground">Notas</dt>
            <dd class="whitespace-pre-line break-words">{{ selected.data.value.notes }}</dd>
          </div>
        </dl>

        <h4 class="text-sm font-semibold text-mono">Historial de revisiones</h4>
        <p v-if="revisions.loading.value" role="status" class="text-sm text-muted-foreground">
          Cargando revisiones…
        </p>
        <div
          v-else-if="revisions.error.value"
          role="alert"
          class="space-y-2 text-sm text-destructive"
        >
          <p>{{ revisions.error.value.message }}</p>
          <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="revisions.reload">
            Reintentar revisiones
          </button>
        </div>
        <p
          v-else-if="!revisions.data.value?.data.length"
          role="status"
          class="text-sm text-muted-foreground"
        >
          Aún no hay revisiones registradas.
        </p>
        <template v-else>
          <div
            role="region"
            aria-label="Tabla de revisiones presupuestarias"
            tabindex="0"
            class="overflow-x-auto"
          >
            <table class="kt-table">
              <thead>
                <tr>
                  <th scope="col">Revisión</th>
                  <th scope="col">Importe anterior</th>
                  <th scope="col">Importe nuevo</th>
                  <th scope="col">Fecha efectiva</th>
                  <th scope="col">Motivo</th>
                  <th scope="col">Fuente documental</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in revisions.data.value.data" :key="item.id">
                  <th scope="row" class="px-4 py-2.5 text-start tabular-nums">
                    {{ item.revision_number }}
                  </th>
                  <td class="whitespace-nowrap tabular-nums">
                    {{ formatMoney(item.previous_amount_bob)
                    }}<span class="block text-xs text-muted-foreground">{{
                      availability[item.previous_availability_status]
                    }}</span>
                  </td>
                  <td class="whitespace-nowrap tabular-nums">
                    {{ formatMoney(item.new_amount_bob)
                    }}<span class="block text-xs text-muted-foreground">{{
                      availability[item.new_availability_status]
                    }}</span>
                  </td>
                  <td class="whitespace-nowrap">{{ item.effective_date ?? 'N/D' }}</td>
                  <td class="min-w-36 whitespace-normal break-words">{{ item.reason ?? 'N/D' }}</td>
                  <td class="min-w-36 whitespace-normal break-words">
                    {{ item.investment_source?.title ?? item.source_reference ?? 'N/D' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <TerritoryPagination
            :meta="revisions.data.value.meta"
            label="Paginación de revisiones"
            @page="revisionPage = $event"
          />
        </template>
      </section>
    </div>
  </section>

  <FormDialog
    v-if="modal"
    :title="
      modal === 'revise'
        ? 'Registrar revisión presupuestaria'
        : projectId === undefined
          ? 'Presupuesto inicial'
          : 'Registrar presupuesto'
    "
    :busy="busy"
    :dirty="dirty"
    wide
    @close="modal = null"
  >
    <form ref="formElement" class="space-y-4" autocomplete="off" @submit.prevent="save">
      <p v-if="busy" role="status" class="sr-only">Guardando…</p>
      <fieldset :disabled="busy" class="min-w-0 space-y-4">
        <p
          v-if="failure"
          role="alert"
          class="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          {{ failure.message }}
        </p>
        <div v-if="original" class="rounded-lg bg-secondary p-3 text-sm text-mono">
          Gestión {{ original.fiscal_year }}. Importe vigente
          {{ formatMoney(original.amount_bob) }}.
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <label v-if="modal === 'create'" class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Gestión</span>
            <input
              v-model="draft.fiscal_year"
              name="fiscal_year"
              type="number"
              min="1900"
              max="2100"
              required
              :aria-invalid="Boolean(fieldError('fiscal_year'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('fiscal_year')" class="block text-destructive">{{
              fieldError('fiscal_year')
            }}</span>
          </label>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Disponibilidad</span>
            <select
              v-model="draft.availability_status"
              name="availability_status"
              :aria-invalid="Boolean(fieldError('availability_status'))"
              class="kt-select w-full text-foreground"
            >
              <option v-for="(label, value) in availability" :key="value" :value="value">
                {{ label }}
              </option>
            </select>
            <span v-if="fieldError('availability_status')" class="block text-destructive">{{
              fieldError('availability_status')
            }}</span>
          </label>
          <label
            v-if="draft.availability_status === 'reported'"
            class="block space-y-1.5 text-sm font-medium text-mono"
          >
            <span>Importe en bolivianos</span>
            <input
              v-model="draft.amount_bob"
              name="amount_bob"
              inputmode="decimal"
              required
              :aria-invalid="Boolean(fieldError('amount_bob'))"
              class="kt-input w-full tabular-nums text-foreground"
            />
            <span v-if="fieldError('amount_bob')" class="block text-destructive">{{
              fieldError('amount_bob')
            }}</span>
          </label>
          <label v-if="modal === 'create'" class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Fecha de verificación</span>
            <input
              v-model="draft.verified_at"
              name="verified_at"
              type="date"
              :aria-invalid="Boolean(fieldError('verified_at'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('verified_at')" class="block text-destructive">{{
              fieldError('verified_at')
            }}</span>
          </label>
          <label v-else class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Fecha efectiva</span>
            <input
              v-model="draft.effective_date"
              name="effective_date"
              type="date"
              :aria-invalid="Boolean(fieldError('effective_date'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('effective_date')" class="block text-destructive">{{
              fieldError('effective_date')
            }}</span>
          </label>
        </div>
        <div v-if="canReadSources" class="flex flex-wrap items-end gap-2">
          <label class="min-w-0 grow space-y-1.5 text-sm font-medium text-mono">
            <span>Buscar fuente documental</span>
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
          <span>Fuente documental</span>
          <select
            v-model="draft.investment_source_id"
            name="investment_source_id"
            class="kt-select w-full text-foreground"
            :disabled="!canReadSources"
            :aria-invalid="Boolean(fieldError('investment_source_id'))"
            @change="sourceChanged"
          >
            <option :value="null">Sin fuente vinculada</option>
            <option
              v-if="
                draft.investment_source_id !== null &&
                !sources.data.value?.data.some((item) => item.id === draft.investment_source_id)
              "
              :value="draft.investment_source_id"
            >
              {{ sourceName || 'Fuente #' + draft.investment_source_id }}
            </option>
            <option v-for="item in sources.data.value?.data ?? []" :key="item.id" :value="item.id">
              {{ item.title }}
            </option>
          </select>
          <span v-if="fieldError('investment_source_id')" class="block text-destructive">{{
            fieldError('investment_source_id')
          }}</span>
        </label>
        <p v-if="sources.loading.value" role="status" class="text-sm text-muted-foreground">
          Cargando fuentes…
        </p>
        <div
          v-else-if="sources.error.value"
          role="alert"
          class="space-y-2 text-sm text-destructive"
        >
          <p>{{ sources.error.value.message }}</p>
          <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="sources.reload">
            Reintentar fuentes
          </button>
        </div>
        <TerritoryPagination
          :meta="sources.data.value?.meta ?? null"
          label="Paginación de fuentes disponibles"
          @page="sourcePage = $event"
        />
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Referencia documental</span>
            <input
              v-model="draft.source_reference"
              name="source_reference"
              :aria-invalid="Boolean(fieldError('source_reference'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('source_reference')" class="block text-destructive">{{
              fieldError('source_reference')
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
        </div>
        <label v-if="modal === 'create'" class="block space-y-1.5 text-sm font-medium text-mono">
          <span>Notas</span>
          <textarea
            v-model="draft.notes"
            name="notes"
            rows="3"
            :aria-invalid="Boolean(fieldError('notes'))"
            class="kt-textarea w-full text-foreground"
          />
          <span v-if="fieldError('notes')" class="block text-destructive">{{
            fieldError('notes')
          }}</span>
        </label>
        <label v-else class="block space-y-1.5 text-sm font-medium text-mono">
          <span>Motivo</span>
          <textarea
            v-model="draft.reason"
            name="reason"
            rows="3"
            :aria-invalid="Boolean(fieldError('reason'))"
            class="kt-textarea w-full text-foreground"
          />
          <span v-if="fieldError('reason')" class="block text-destructive">{{
            fieldError('reason')
          }}</span>
        </label>
        <div class="flex justify-end">
          <button type="submit" class="kt-btn kt-btn-primary" :disabled="busy || !canSave">
            {{ busy ? 'Guardando…' : projectId === undefined ? 'Preparar presupuesto' : 'Guardar' }}
          </button>
        </div>
      </fieldset>
    </form>
  </FormDialog>
</template>
