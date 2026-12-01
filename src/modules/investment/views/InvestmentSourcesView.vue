<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import FormDialog from '@/components/ui/FormDialog.vue'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import { firstFieldError, getApiError, type ApiError } from '@/shared/api/errors'
import { useAuthStore } from '@/stores/auth'
import { catalogsApi } from '../api/catalogs.api'
import { sourcesApi } from '../api/sources.api'
import InvestmentCatalogFilter from '../components/InvestmentCatalogFilter.vue'
import { useInvestmentQuery } from '../composables/useInvestmentQuery'
import type { InvestmentSource, SourceFilters, SourceInput } from '../types/sources.types'

const auth = useAuthStore()
const canReadCatalogs = computed(() => auth.hasPermission('investment.catalogs.view'))
const canCreate = computed(
  () => auth.hasPermission('investment.sources.create') && canReadCatalogs.value,
)
const canUpdate = computed(() => auth.hasPermission('investment.sources.update'))
const institutionFilter = ref<number | null>(null)
const search = ref('')
const fiscalYear = ref<number | undefined>()
const filters = ref<SourceFilters>({ page: 1 })
const list = useInvestmentQuery(
  (signal) => sourcesApi.list(filters.value, signal),
  () => filters.value,
)
const mode = ref<'create' | 'detail' | 'edit' | null>(null)
const selectors = useInvestmentQuery(
  (signal) => catalogsApi.selectors(signal),
  () => auth.currentUser?.id,
  () => canReadCatalogs.value && (mode.value === 'create' || mode.value === 'edit'),
)
const institutions = computed(() => selectors.data.value?.institutions ?? [])
const sourceId = ref<number | null>(null)
const selected = useInvestmentQuery(
  (signal) => sourcesApi.show(sourceId.value!, signal),
  () => sourceId.value,
  () => sourceId.value !== null && mode.value !== null,
)
const busy = ref(false)
const error = ref<ApiError | null>(null)
const success = ref('')
const formElement = ref<HTMLFormElement>()
const form = ref({
  institution_id: null as number | null,
  title: '',
  source_type: '',
  fiscal_year: null as number | null,
  provided_by_name: '',
  document_reference: '',
  version_label: '',
  source_url: '',
  received_at: '',
  notes: '',
})
const initial = ref('')
const dirty = computed(
  () => mode.value !== 'detail' && JSON.stringify(form.value) !== initial.value,
)
const fieldError = (name: string) => firstFieldError(error.value?.errors ?? {}, name)
const textFields = [
  { key: 'title', title: 'Título', limit: 255, required: true },
  { key: 'source_type', title: 'Tipo de fuente', limit: 50, required: true },
  { key: 'provided_by_name', title: 'Proporcionada por', limit: 200 },
  { key: 'document_reference', title: 'Referencia documental', limit: 255 },
  { key: 'version_label', title: 'Versión', limit: 100 },
] as const
const hasFilter = computed(() =>
  Boolean(filters.value.search || filters.value.institution_id || filters.value.fiscal_year),
)
const detailRows = computed(() => {
  const item = selected.data.value
  return item
    ? [
        {
          title: 'Institución',
          value: item.institution?.name ?? 'Registro #' + item.institution_id,
        },
        ...textFields.map(({ title, key }) => ({ title, value: item[key] })),
        { title: 'Gestión', value: item.fiscal_year },
        { title: 'Fecha de recepción', value: item.received_at },
        { title: 'Notas', value: item.notes },
      ]
    : []
})

function apply() {
  const year = fiscalYear.value
  filters.value = {
    page: 1,
    search: search.value.trim() || undefined,
    institution_id: institutionFilter.value ?? undefined,
    fiscal_year: typeof year === 'number' && year >= 1900 && year <= 2100 ? year : undefined,
  }
}
function clearFilters() {
  search.value = ''
  institutionFilter.value = null
  fiscalYear.value = undefined
  apply()
}

function fill(source: InvestmentSource | null) {
  form.value = {
    institution_id: source?.institution_id ?? null,
    title: source?.title ?? '',
    source_type: source?.source_type ?? '',
    fiscal_year: source?.fiscal_year ?? null,
    provided_by_name: source?.provided_by_name ?? '',
    document_reference: source?.document_reference ?? '',
    version_label: source?.version_label ?? '',
    source_url: source?.source_url ?? '',
    received_at: source?.received_at ?? '',
    notes: source?.notes ?? '',
  }
  initial.value = JSON.stringify(form.value)
}
watch(selected.data, (source) => {
  if (source && mode.value === 'edit') fill(source)
})

function start(next: 'create' | 'detail' | 'edit', id?: number) {
  if (next === 'create' && !canCreate.value) return
  if (next === 'edit' && !canUpdate.value) return
  error.value = null
  sourceId.value = id ?? null
  fill(next === 'edit' && selected.data.value?.id === id ? selected.data.value : null)
  mode.value = next
}
function close() {
  if (busy.value) return
  mode.value = null
  sourceId.value = null
}

function allowLeave() {
  return (
    !mode.value ||
    (!busy.value && (!dirty.value || window.confirm('¿Descartar los cambios de la fuente?')))
  )
}
onBeforeRouteLeave((to) => (to.name === 'login' && !auth.isAuthenticated) || allowLeave())
onBeforeRouteUpdate((to, from) => to.query.tab === from.query.tab || allowLeave())
function beforeUnload(event: BeforeUnloadEvent) {
  if (mode.value && (dirty.value || busy.value)) event.preventDefault()
}
window.addEventListener('beforeunload', beforeUnload)
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))

async function save() {
  const editing = mode.value === 'edit'
  const institutionId = form.value.institution_id
  if (busy.value || institutionId === null || (editing ? !canUpdate.value : !canCreate.value))
    return
  const title = form.value.title.trim()
  const sourceType = form.value.source_type.trim()
  if (!title || !sourceType) return

  const nullable = (value: string) => value.trim() || null
  const payload: SourceInput = {
    institution_id: institutionId,
    title,
    source_type: sourceType,
    fiscal_year: form.value.fiscal_year || null,
    provided_by_name: nullable(form.value.provided_by_name),
    document_reference: nullable(form.value.document_reference),
    version_label: nullable(form.value.version_label),
    source_url: nullable(form.value.source_url),
    received_at: nullable(form.value.received_at),
    notes: nullable(form.value.notes),
  }
  busy.value = true
  error.value = null
  try {
    if (editing && sourceId.value !== null) {
      const original = selected.data.value
      if (!original) return
      const changed = Object.fromEntries(
        Object.entries(payload).filter(
          ([field, value]) => original[field as keyof SourceInput] !== value,
        ),
      ) as Partial<SourceInput>
      if (Object.keys(changed).length) await sourcesApi.update(sourceId.value, changed)
    } else {
      await sourcesApi.create(payload)
    }
    success.value = editing
      ? 'Se actualizaron los datos de la fuente.'
      : 'Se registró la fuente de información.'
    mode.value = null
    sourceId.value = null
    await list.reload()
  } catch (failure) {
    error.value = getApiError(failure)
  } finally {
    busy.value = false
  }
  if (error.value) {
    await nextTick()
    formElement.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }
}
</script>

<template>
  <div class="space-y-3">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-base font-semibold text-mono">Fuentes de información</h2>
      <button v-if="canCreate" type="button" class="kt-btn kt-btn-primary" @click="start('create')">
        <i class="ki-filled ki-plus" aria-hidden="true" /> Registrar fuente
      </button>
    </header>
    <p v-if="success" role="status" class="rounded-lg bg-success/10 p-3 text-sm text-foreground">
      {{ success }}
    </p>
    <section class="kt-card" aria-label="Filtros de fuentes">
      <form class="kt-card-content flex flex-wrap items-end gap-3" @submit.prevent="apply">
        <label class="flex min-w-0 grow flex-col gap-1.5 text-sm font-medium text-mono">
          Buscar fuentes
          <input
            v-model="search"
            type="search"
            name="search"
            maxlength="150"
            class="kt-input w-full text-foreground"
            placeholder="Título o referencia…"
          />
        </label>
        <InvestmentCatalogFilter
          v-if="canReadCatalogs"
          v-model="institutionFilter"
          catalog="institutions"
          label="Institución"
          name="institution_id"
          class="w-full sm:max-w-72"
        />
        <label class="flex max-w-32 flex-col gap-1.5 text-sm font-medium text-mono">
          Gestión
          <input
            v-model.number="fiscalYear"
            name="fiscal_year"
            type="number"
            min="1900"
            max="2100"
            class="kt-input w-full text-foreground"
          />
        </label>
        <button type="submit" class="kt-btn kt-btn-primary">Buscar</button>
        <button v-if="hasFilter" type="button" class="kt-btn kt-btn-outline" @click="clearFilters">
          Limpiar filtros
        </button>
      </form>
    </section>

    <section
      class="kt-card min-w-0"
      aria-label="Resultados de fuentes"
      :aria-busy="list.loading.value"
    >
      <p
        v-if="list.loading.value"
        role="status"
        class="kt-card-content text-sm text-muted-foreground"
      >
        Cargando fuentes…
      </p>
      <div
        v-else-if="list.error.value"
        class="kt-card-content space-y-2 text-sm text-destructive"
        role="alert"
      >
        <p>{{ list.error.value.message }}</p>
        <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="list.reload">
          Reintentar
        </button>
      </div>
      <p
        v-else-if="!list.data.value?.data.length"
        class="kt-card-content text-sm text-muted-foreground"
        role="status"
      >
        {{
          hasFilter
            ? 'No hay fuentes que coincidan con los filtros.'
            : 'Aún no hay fuentes registradas.'
        }}
      </p>
      <template v-else>
        <div
          class="overflow-x-auto"
          tabindex="0"
          role="region"
          aria-label="Tabla de fuentes de información"
        >
          <table class="kt-table">
            <thead>
              <tr>
                <th scope="col">Fuente</th>
                <th scope="col">Institución</th>
                <th scope="col">Tipo</th>
                <th scope="col">Gestión</th>
                <th v-if="canUpdate" scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in list.data.value.data" :key="item.id">
                <th scope="row" class="min-w-44 whitespace-normal px-4 py-2.5 text-start">
                  <button
                    type="button"
                    class="break-words text-start font-medium text-mono underline underline-offset-2 hover:decoration-primary"
                    @click="start('detail', item.id)"
                  >
                    {{ item.title }}
                  </button>
                  <span
                    v-if="item.document_reference"
                    class="mt-1 block break-words text-xs text-muted-foreground"
                    >{{ item.document_reference }}</span
                  >
                </th>
                <td>{{ item.institution?.name ?? 'Registro #' + item.institution_id }}</td>
                <td>{{ item.source_type }}</td>
                <td class="tabular-nums">{{ item.fiscal_year ?? 'N/D' }}</td>
                <td v-if="canUpdate">
                  <button
                    type="button"
                    class="kt-btn kt-btn-sm kt-btn-outline"
                    :aria-label="'Editar ' + item.title"
                    @click="start('edit', item.id)"
                  >
                    Editar
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="kt-card-content">
          <TerritoryPagination
            :meta="list.data.value.meta"
            label="Paginación de fuentes"
            @page="filters = { ...filters, page: $event }"
          />
        </div>
      </template>
    </section>
  </div>

  <FormDialog
    v-if="mode"
    :title="
      mode === 'create'
        ? 'Registrar fuente'
        : mode === 'edit'
          ? 'Editar fuente'
          : 'Detalle de la fuente'
    "
    :busy="busy"
    :dirty="dirty"
    wide
    @close="close"
  >
    <p v-if="selected.loading.value" class="text-sm text-muted-foreground" role="status">
      Cargando fuente…
    </p>
    <div v-else-if="selected.error.value" class="space-y-2 text-sm text-destructive" role="alert">
      <p>{{ selected.error.value.message }}</p>
      <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="selected.reload">
        Reintentar
      </button>
    </div>
    <template v-else-if="mode === 'detail' && selected.data.value">
      <dl class="grid gap-4 sm:grid-cols-2">
        <div v-for="field in detailRows" :key="field.title" class="min-w-0">
          <dt class="text-sm text-muted-foreground">{{ field.title }}</dt>
          <dd class="break-words text-sm font-medium text-mono">{{ field.value ?? 'N/D' }}</dd>
        </div>
      </dl>
      <a
        v-if="
          selected.data.value.source_url && /^https?:\/\//i.test(selected.data.value.source_url)
        "
        :href="selected.data.value.source_url"
        class="kt-btn kt-btn-outline"
        target="_blank"
        rel="noopener noreferrer"
        >Abrir referencia en otra pestaña</a
      >
    </template>
    <form
      v-else-if="mode === 'create' || (mode === 'edit' && selected.data.value)"
      ref="formElement"
      class="space-y-4"
      autocomplete="off"
      @submit.prevent="save"
    >
      <p v-if="busy" role="status" class="sr-only">Guardando…</p>
      <fieldset :disabled="busy" class="min-w-0 space-y-4">
        <p
          v-if="error"
          role="alert"
          class="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          {{ error.message }}
        </p>
        <label class="block space-y-1.5 text-sm font-medium text-mono">
          <span>Institución</span>
          <select
            v-model="form.institution_id"
            name="institution_id"
            class="kt-select w-full text-foreground"
            required
            :disabled="
              Boolean(selectors.error.value) || !canReadCatalogs || selectors.loading.value
            "
            :aria-invalid="Boolean(fieldError('institution_id'))"
          >
            <option value="" disabled>Selecciona una institución</option>
            <option
              v-if="
                selected.data.value &&
                !institutions.some((item) => item.id === selected.data.value?.institution_id)
              "
              :value="selected.data.value.institution_id"
            >
              {{
                selected.data.value.institution?.name ??
                'Registro #' + selected.data.value.institution_id
              }}
              (institución actual)
            </option>
            <option v-for="item in institutions" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select>
          <span v-if="fieldError('institution_id')" class="block text-destructive">{{
            fieldError('institution_id')
          }}</span>
        </label>
        <p v-if="selectors.error.value" role="alert" class="text-sm text-destructive">
          {{ selectors.error.value.message }}
          <button
            type="button"
            class="kt-btn kt-btn-sm kt-btn-outline ms-2"
            @click="selectors.reload"
          >
            Reintentar instituciones
          </button>
        </p>
        <div class="grid gap-4 sm:grid-cols-2">
          <label
            v-for="field in textFields"
            :key="field.key"
            class="block space-y-1.5 text-sm font-medium text-mono"
          >
            <span>{{ field.title }}</span>
            <input
              v-model="form[field.key]"
              :name="field.key"
              :maxlength="field.limit"
              :required="'required' in field"
              :aria-invalid="Boolean(fieldError(field.key))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError(field.key)" class="block text-destructive">{{
              fieldError(field.key)
            }}</span>
          </label>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Gestión</span>
            <input
              v-model.number="form.fiscal_year"
              name="fiscal_year"
              type="number"
              min="1900"
              max="2100"
              :aria-invalid="Boolean(fieldError('fiscal_year'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('fiscal_year')" class="block text-destructive">{{
              fieldError('fiscal_year')
            }}</span>
          </label>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Fecha de recepción</span>
            <input
              v-model="form.received_at"
              name="received_at"
              type="date"
              :aria-invalid="Boolean(fieldError('received_at'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('received_at')" class="block text-destructive">{{
              fieldError('received_at')
            }}</span>
          </label>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>URL de la fuente</span>
            <input
              v-model="form.source_url"
              name="source_url"
              type="url"
              :aria-invalid="Boolean(fieldError('source_url'))"
              class="kt-input w-full text-foreground"
            />
            <span v-if="fieldError('source_url')" class="block text-destructive">{{
              fieldError('source_url')
            }}</span>
          </label>
        </div>
        <label class="block space-y-1.5 text-sm font-medium text-mono">
          <span>Notas</span>
          <textarea
            v-model="form.notes"
            name="notes"
            rows="3"
            :aria-invalid="Boolean(fieldError('notes'))"
            class="kt-textarea w-full text-foreground"
          />
          <span v-if="fieldError('notes')" class="block text-destructive">{{
            fieldError('notes')
          }}</span>
        </label>
        <div class="flex justify-end">
          <button
            type="submit"
            class="kt-btn kt-btn-primary"
            :disabled="busy || (mode === 'create' ? !canCreate : !canUpdate)"
          >
            {{ busy ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </fieldset>
    </form>
  </FormDialog>
</template>
