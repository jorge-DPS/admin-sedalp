<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import FormDialog from '@/components/ui/FormDialog.vue'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import { firstFieldError, getApiError, type ApiError } from '@/shared/api/errors'
import { useAuthStore } from '@/stores/auth'
import { catalogsApi } from '../api/catalogs.api'
import ProjectStatusBadge from '../components/ProjectStatusBadge.vue'
import { useInvestmentQuery } from '../composables/useInvestmentQuery'
import { investmentCatalogPages } from '../navigation'
import type {
  CatalogEntry,
  CatalogInput,
  InvestmentCatalog,
  TrafficLight,
} from '../types/catalogs.types'

const props = defineProps<{ catalog: InvestmentCatalog }>()
const auth = useAuthStore()
const title = computed(
  () => investmentCatalogPages.find((item) => item.catalog === props.catalog)?.title ?? 'Catálogo',
)
const limit = {
  institutions: 200,
  sectors: 150,
  strategic_axes: 200,
  intervention_types: 150,
  project_statuses: 100,
}
const codeLimit = computed(() =>
  props.catalog === 'institutions' ? 20 : props.catalog === 'project_statuses' ? 50 : 0,
)
const trafficLabels: Record<TrafficLight, string> = { green: 'Verde', amber: 'Ámbar', red: 'Rojo' }
const canCreate = computed(() => auth.hasPermission('investment.catalogs.create'))
const canUpdate = computed(() => auth.hasPermission('investment.catalogs.update'))
const page = ref(1)
const query = useInvestmentQuery(
  (signal) => catalogsApi.list(props.catalog, page.value, signal),
  () => props.catalog + ':' + page.value,
)
const open = ref(false)
const editing = ref<CatalogEntry | null>(null)
const form = ref({ name: '', code: '', active: true, traffic_light: '' as TrafficLight | '' })
const initial = ref('')
const dirty = computed(() => JSON.stringify(form.value) !== initial.value)
const busy = ref(false)
const error = ref<ApiError | null>(null)
const success = ref('')
const formElement = ref<HTMLFormElement>()
const canSave = computed(() => (editing.value ? canUpdate.value : canCreate.value))
const fieldError = (name: string) => firstFieldError(error.value?.errors ?? {}, name)

watch(
  () => props.catalog,
  () => {
    page.value = 1
    open.value = false
    success.value = ''
  },
  { flush: 'sync' },
)

function start(entry: CatalogEntry | null = null) {
  if (entry ? !canUpdate.value : !canCreate.value) return
  editing.value = entry
  form.value = {
    name: entry?.name ?? '',
    code: entry?.code ?? '',
    active: entry?.active ?? true,
    traffic_light: entry?.traffic_light ?? '',
  }
  initial.value = JSON.stringify(form.value)
  error.value = null
  open.value = true
}

function allowLeave() {
  return (
    !open.value ||
    (!busy.value && (!dirty.value || window.confirm('¿Descartar los cambios del catálogo?')))
  )
}
onBeforeRouteLeave((to) => (to.name === 'login' && !auth.isAuthenticated) || allowLeave())
onBeforeRouteUpdate((to, from) => to.query.tab === from.query.tab || allowLeave())
function beforeUnload(event: BeforeUnloadEvent) {
  if (open.value && (dirty.value || busy.value)) event.preventDefault()
}
window.addEventListener('beforeunload', beforeUnload)
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))

async function save() {
  if (busy.value || !canSave.value) return
  const name = form.value.name.trim()
  const code = form.value.code.trim()
  const trafficLight = form.value.traffic_light
  const catalog = props.catalog
  if (!name || (codeLimit.value && !code) || (catalog === 'project_statuses' && !trafficLight))
    return
  const payload: CatalogInput = { name, active: form.value.active }
  if (codeLimit.value) payload.code = code
  if (catalog === 'project_statuses' && trafficLight) payload.traffic_light = trafficLight

  busy.value = true
  error.value = null
  try {
    const entry = editing.value
    if (entry) {
      const changed = Object.fromEntries(
        Object.entries(payload).filter(
          ([field, value]) => entry[field as keyof CatalogInput] !== value,
        ),
      ) as Partial<CatalogInput>
      if (Object.keys(changed).length) await catalogsApi.update(catalog, entry.id, changed)
    } else {
      await catalogsApi.create(catalog, payload)
    }
    success.value = editing.value
      ? 'Se actualizaron los datos del registro.'
      : 'Se registró la nueva opción.'
    open.value = false
    await query.reload()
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
      <h2 class="text-base font-semibold text-mono">{{ title }}</h2>
      <button v-if="canCreate" type="button" class="kt-btn kt-btn-primary" @click="start()">
        <i class="ki-filled ki-plus" aria-hidden="true" /> Nuevo registro
      </button>
    </header>
    <p v-if="success" role="status" class="rounded-lg bg-success/10 p-3 text-sm text-foreground">
      {{ success }}
    </p>
    <section class="kt-card min-w-0" :aria-label="title" :aria-busy="query.loading.value">
      <div
        v-if="query.loading.value"
        class="kt-card-content text-sm text-muted-foreground"
        role="status"
      >
        Cargando catálogo…
      </div>
      <div
        v-else-if="query.error.value"
        class="kt-card-content space-y-2 text-sm text-destructive"
        role="alert"
      >
        <p>{{ query.error.value.message }}</p>
        <button type="button" class="kt-btn kt-btn-sm kt-btn-outline" @click="query.reload">
          Reintentar
        </button>
      </div>
      <p
        v-else-if="!query.data.value?.data.length"
        class="kt-card-content text-sm text-muted-foreground"
        role="status"
      >
        Aún no hay registros en el catálogo.
      </p>
      <template v-else>
        <div
          class="overflow-x-auto"
          tabindex="0"
          role="region"
          :aria-label="'Tabla de ' + title.toLowerCase()"
        >
          <table class="kt-table">
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th v-if="codeLimit" scope="col">Código</th>
                <th v-if="catalog === 'project_statuses'" scope="col">Semáforo</th>
                <th scope="col">Disponibilidad</th>
                <th v-if="canUpdate" scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="entry in query.data.value.data" :key="entry.id">
                <th
                  scope="row"
                  class="min-w-36 whitespace-normal break-words px-4 py-2.5 text-start font-medium text-mono"
                >
                  {{ entry.name }}
                </th>
                <td v-if="codeLimit">{{ entry.code }}</td>
                <td v-if="catalog === 'project_statuses'">
                  <ProjectStatusBadge
                    v-if="entry.traffic_light"
                    :status="{ ...entry, name: trafficLabels[entry.traffic_light] }"
                  />
                </td>
                <td>
                  <span
                    class="kt-badge kt-badge-outline"
                    :class="entry.active ? 'kt-badge-success' : 'kt-badge-secondary'"
                    >{{ entry.active ? 'Activo' : 'Inactivo' }}</span
                  >
                </td>
                <td v-if="canUpdate">
                  <button
                    type="button"
                    class="kt-btn kt-btn-sm kt-btn-outline"
                    :aria-label="'Editar ' + entry.name"
                    @click="start(entry)"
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
            :meta="query.data.value.meta"
            label="Paginación de catálogo"
            @page="page = $event"
          />
        </div>
      </template>
    </section>
  </div>

  <FormDialog
    v-if="open"
    :title="editing ? 'Editar registro' : 'Nuevo registro'"
    :busy="busy"
    :dirty="dirty"
    @close="open = false"
  >
    <form ref="formElement" class="space-y-4" autocomplete="off" @submit.prevent="save">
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
          <span>Nombre</span>
          <input
            v-model="form.name"
            name="name"
            class="kt-input w-full text-foreground"
            :maxlength="limit[catalog]"
            :aria-invalid="Boolean(fieldError('name'))"
            required
          />
          <span v-if="fieldError('name')" class="block text-destructive">{{
            fieldError('name')
          }}</span>
        </label>
        <label v-if="codeLimit" class="block space-y-1.5 text-sm font-medium text-mono">
          <span>Código</span>
          <input
            v-model="form.code"
            name="code"
            class="kt-input w-full text-foreground"
            :maxlength="codeLimit"
            :aria-invalid="Boolean(fieldError('code'))"
            spellcheck="false"
            required
          />
          <span v-if="fieldError('code')" class="block text-destructive">{{
            fieldError('code')
          }}</span>
        </label>
        <label
          v-if="catalog === 'project_statuses'"
          class="block space-y-1.5 text-sm font-medium text-mono"
        >
          <span>Semáforo</span>
          <select
            v-model="form.traffic_light"
            name="traffic_light"
            class="kt-select w-full text-foreground"
            :aria-invalid="Boolean(fieldError('traffic_light'))"
            required
          >
            <option value="">Selecciona un color</option>
            <option v-for="(label, value) in trafficLabels" :key="value" :value="value">
              {{ label }}
            </option>
          </select>
          <span v-if="fieldError('traffic_light')" class="block text-destructive">{{
            fieldError('traffic_light')
          }}</span>
        </label>
        <label class="flex w-fit items-center gap-2 text-sm font-medium text-mono"
          ><input v-model="form.active" name="active" type="checkbox" class="kt-checkbox" />
          Activo</label
        >
        <div class="flex justify-end">
          <button type="submit" class="kt-btn kt-btn-primary" :disabled="busy || !canSave">
            {{ busy ? 'Guardando…' : 'Guardar' }}
          </button>
        </div>
      </fieldset>
    </form>
  </FormDialog>
</template>
