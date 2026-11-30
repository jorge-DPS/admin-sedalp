<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import AccessPageHeader from '@/components/ui/AccessPageHeader.vue'
import FormDialog from '@/components/ui/FormDialog.vue'
import { getApiError, type ApiError } from '@/shared/api/errors'
import { useAuthStore } from '@/stores/auth'
import { projectsApi } from '../api/projects.api'
import ProjectBudgets from '../components/ProjectBudgets.vue'
import ProjectStatusBadge from '../components/ProjectStatusBadge.vue'
import type { Project } from '../types/project.types'
import { formatMoney } from '../utils/money'

type ProjectAction = 'publish' | 'withdraw' | 'remove'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const projectId = computed(() => Number(route.params.projectId))
const project = shallowRef<Project | null>(null)
const loading = ref(true)
const error = shallowRef<ApiError | null>(null)
const success = ref('')
const action = ref<ProjectAction | null>(null)
const actionError = ref('')
const busy = ref(false)
const canEdit = computed(() => auth.hasPermission('investment.projects.update'))
const canPublish = computed(() => auth.hasPermission('investment.projects.publish'))
const canRemove = computed(() => auth.hasPermission('investment.projects.delete'))
const canReadBudgets = computed(() => auth.hasPermission('investment.budgets.view'))
const formatter = new Intl.DateTimeFormat('es-BO', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/La_Paz',
})
let request: AbortController | undefined

const confirmations = {
  publish: {
    title: 'Publicar proyecto',
    message: 'El proyecto quedará visible en el portal público.',
    button: 'Publicar',
  },
  withdraw: {
    title: 'Despublicar proyecto',
    message: 'El proyecto dejará de estar visible en el portal público.',
    button: 'Despublicar',
  },
  remove: {
    title: 'Eliminar proyecto',
    message: 'Confirma que quieres retirar este proyecto del registro administrativo.',
    button: 'Eliminar',
  },
}
const confirmation = computed(() => action.value && confirmations[action.value])
const displayName = computed(
  () => project.value?.short_name || project.value?.name || 'Detalle del proyecto',
)

function catalogLabel(
  item: { name: string; active: boolean } | null | undefined,
  id: number | null,
): string {
  if (!item) return id === null ? 'N/D' : 'Registro #' + id
  return item.name + (item.active ? '' : ' (inactivo)')
}

const sections = computed<
  { title: string; fields: [string, string | number | null | undefined][] }[]
>(() => {
  const value = project.value
  if (!value) return []
  return [
    {
      title: 'Información general',
      fields: [
        ['Nombre completo', value.name],
        ['Institución', catalogLabel(value.institution, value.institution_id)],
        ['Código de origen', value.source_code],
        ['Unidad ejecutora', value.executing_unit],
      ],
    },
    {
      title: 'Clasificación',
      fields: [
        ['Sector', catalogLabel(value.sector, value.sector_id)],
        ['Eje estratégico', catalogLabel(value.strategic_axis, value.strategic_axis_id)],
        ['Tipo de intervención', catalogLabel(value.intervention_type, value.intervention_type_id)],
        ['Fase del ciclo', value.cycle_phase],
        [
          'Condición',
          value.project_condition === 'new'
            ? 'Nuevo'
            : value.project_condition === 'continuing'
              ? 'De continuidad'
              : null,
        ],
        [
          'Origen de la condición',
          value.condition_origin === 'declared'
            ? 'Declarada'
            : value.condition_origin === 'inferred'
              ? 'Inferida'
              : null,
        ],
        ['Estado según la fuente', value.original_status],
      ],
    },
    {
      title: 'Cobertura territorial',
      fields: [
        ['Provincia principal', catalogLabel(value.main_province, value.main_province_id)],
        [
          'Provincias beneficiadas',
          value.provinces?.map((item) => catalogLabel(item, item.id)).join(', '),
        ],
        [
          'Municipios beneficiados',
          value.municipalities?.map((item) => catalogLabel(item, item.id)).join(', '),
        ],
        ['Alcance territorial', value.territorial_scope],
      ],
    },
    {
      title: 'Información financiera',
      fields: [
        ['Costo total en bolivianos', formatMoney(value.total_cost_bob)],
        ['Fuente de financiamiento', value.funding_source],
      ],
    },
    {
      title: 'Información documental',
      fields: [
        [
          'Fuente de información principal',
          value.primary_investment_source?.title ??
            (value.primary_investment_source_id === null
              ? null
              : 'Registro #' + value.primary_investment_source_id),
        ],
        ['Referencia', value.source_reference],
        ['Año de origen', value.source_year],
      ],
    },
  ]
})

async function load() {
  request?.abort()
  project.value = null
  action.value = null
  actionError.value = ''
  success.value =
    typeof history.state?.investmentSuccess === 'string' ? history.state.investmentSuccess : ''
  error.value = null
  if (!Number.isSafeInteger(projectId.value) || projectId.value < 1) {
    error.value = { message: 'No se encontró el proyecto.', status: 404, errors: {} }
    loading.value = false
    return
  }
  const controller = new AbortController()
  request = controller
  loading.value = true
  try {
    const result = await projectsApi.show(projectId.value, controller.signal)
    if (!controller.signal.aborted) project.value = result
  } catch (failure) {
    if (!controller.signal.aborted) error.value = getApiError(failure)
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

function startAction(nextAction: ProjectAction) {
  actionError.value = ''
  action.value = nextAction
}

async function confirmAction() {
  const current = project.value
  const operation = action.value
  if (!current || !operation || busy.value) return
  if (operation === 'remove' ? !canRemove.value : !canPublish.value) {
    actionError.value = 'No tienes permiso para realizar esta operación.'
    return
  }
  busy.value = true
  actionError.value = ''
  try {
    if (operation === 'remove') {
      await projectsApi.remove(current.id)
      if (route.name !== 'investment.projects.show' || projectId.value !== current.id) return
      action.value = null
      await router.replace({
        name: 'investment.projects.index',
        query: route.query,
        state: { investmentSuccess: 'Se eliminó el proyecto.' },
      })
    } else {
      const result = await projectsApi.setPublication(current.id, operation === 'publish')
      if (route.name !== 'investment.projects.show' || projectId.value !== current.id) return
      project.value = result
      action.value = null
      success.value = result.is_published ? 'Se publicó el proyecto.' : 'Se despublicó el proyecto.'
    }
  } catch (failure) {
    if (route.name === 'investment.projects.show' && projectId.value === current.id) {
      actionError.value = getApiError(failure).message
    }
  } finally {
    busy.value = false
  }
}
function canLeaveDuringAction() {
  return !busy.value || action.value === null
}
onBeforeRouteLeave((to) => (to.name === 'login' && !auth.isAuthenticated) || canLeaveDuringAction())
onBeforeRouteUpdate(
  (to, from) => to.params.projectId === from.params.projectId || canLeaveDuringAction(),
)
watch(projectId, load, { immediate: true })
onScopeDispose(() => request?.abort())
</script>

<template>
  <AccessPageHeader :title="displayName" description="Ficha administrativa de la inversión." />
  <div class="kt-container-fixed min-w-0 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <RouterLink
        :to="{ name: 'investment.projects.index', query: route.query }"
        class="kt-btn kt-btn-outline"
      >
        <i class="ki-filled ki-arrow-left" aria-hidden="true" /> Volver a proyectos
      </RouterLink>
      <div v-if="project" class="flex flex-wrap gap-2">
        <RouterLink
          v-if="canEdit"
          :to="{
            name: 'investment.projects.edit',
            params: { projectId: project.id },
            query: route.query,
          }"
          class="kt-btn kt-btn-outline"
          >Editar proyecto</RouterLink
        >
        <button
          v-if="canPublish"
          class="kt-btn kt-btn-primary"
          type="button"
          @click="startAction(project.is_published ? 'withdraw' : 'publish')"
        >
          {{ project.is_published ? 'Despublicar' : 'Publicar' }}
        </button>
        <button
          v-if="canRemove"
          class="kt-btn kt-btn-destructive"
          type="button"
          @click="startAction('remove')"
        >
          Eliminar
        </button>
      </div>
    </div>

    <p
      v-if="success"
      class="rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-foreground"
      role="status"
    >
      {{ success }}
    </p>
    <div v-if="loading" class="kt-card p-5 text-sm text-muted-foreground" role="status">
      Cargando proyecto…
    </div>
    <div v-else-if="error" class="kt-card space-y-2 p-5" role="alert">
      <p class="text-sm text-destructive">
        {{ error.status === 404 ? 'No se encontró el proyecto.' : error.message }}
      </p>
      <button
        v-if="error.status !== 403 && error.status !== 404"
        class="kt-btn kt-btn-outline"
        type="button"
        @click="load"
      >
        Reintentar
      </button>
    </div>
    <template v-else-if="project">
      <section class="kt-card">
        <div class="kt-card-content grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div>
            <h2 class="mb-2 text-sm font-semibold text-mono">Publicación</h2>
            <span
              class="kt-badge kt-badge-outline"
              :class="project.is_published ? 'kt-badge-success' : 'kt-badge-secondary'"
              >{{ project.is_published ? 'Publicado' : 'Sin publicar' }}</span
            >
            <p v-if="project.published_at" class="mt-1.5 text-sm text-muted-foreground">
              <time :datetime="project.published_at">{{
                formatter.format(new Date(project.published_at))
              }}</time>
            </p>
          </div>
          <div>
            <h2 class="mb-2 text-sm font-semibold text-mono">Estado normalizado</h2>
            <ProjectStatusBadge :status="project.project_status" />
          </div>
        </div>
      </section>

      <section v-for="section in sections" :key="section.title" class="kt-card min-w-0">
        <div class="kt-card-header">
          <h2 class="kt-card-title">{{ section.title }}</h2>
        </div>
        <dl class="kt-card-content grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div v-for="[label, value] in section.fields" :key="label" class="min-w-0">
            <dt class="text-sm text-muted-foreground">{{ label }}</dt>
            <dd class="mt-1 whitespace-pre-line break-words text-sm font-medium text-mono">
              {{ value === '' ? 'N/D' : (value ?? 'N/D') }}
            </dd>
          </div>
        </dl>
      </section>

      <ProjectBudgets
        v-if="canReadBudgets"
        :key="project.id"
        :project-id="project.id"
        :institution-id="project.institution_id"
      />
    </template>
  </div>

  <FormDialog
    v-if="confirmation"
    :title="confirmation.title"
    :description="confirmation.message"
    :busy="busy"
    @close="action = null"
  >
    <p v-if="actionError" class="text-sm text-destructive" role="alert">{{ actionError }}</p>
    <div class="flex flex-wrap justify-end gap-2">
      <button class="kt-btn kt-btn-outline" type="button" :disabled="busy" @click="action = null">
        Cancelar
      </button>
      <button
        class="kt-btn"
        :class="action === 'remove' ? 'kt-btn-destructive' : 'kt-btn-primary'"
        type="button"
        :disabled="busy"
        @click="confirmAction"
      >
        {{ busy ? 'Procesando…' : confirmation.button }}
      </button>
    </div>
  </FormDialog>
</template>
