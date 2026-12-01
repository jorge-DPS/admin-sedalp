<script setup lang="ts">
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AccessPageHeader from '@/components/ui/AccessPageHeader.vue'
import { getApiError, type ApiError } from '@/shared/api/errors'
import { useAuthStore } from '@/stores/auth'
import { projectsApi } from '../api/projects.api'
import ProjectForm from '../components/ProjectForm.vue'
import type { Project } from '../types/project.types'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const editing = computed(() => route.name === 'investment.projects.edit')
const projectId = computed(() => Number(route.params.projectId))
const project = shallowRef<Project | null>(null)
const loading = ref(false)
const error = shallowRef<ApiError | null>(null)
const catalogPermissionMissing = computed(
  () => !editing.value && !auth.hasPermission('investment.catalogs.view'),
)
const query = computed(() => route.query)
let request: AbortController | undefined

async function load() {
  request?.abort()
  project.value = null
  error.value = null
  if (!editing.value) {
    loading.value = false
    return
  }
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

function cancel() {
  return editing.value
    ? router.push({
        name: 'investment.projects.show',
        params: { projectId: projectId.value },
        query: query.value,
      })
    : router.push({ name: 'investment.projects.index', query: query.value })
}

function saved(value: Project, initialBudgetSaved: boolean) {
  const state = {
    investmentSuccess: editing.value
      ? 'Se guardaron los cambios del proyecto.'
      : initialBudgetSaved
        ? 'Se registraron el proyecto y su presupuesto inicial.'
        : 'Se registró el proyecto.',
  }
  return auth.hasPermission('investment.projects.view')
    ? router.replace({
        name: 'investment.projects.show',
        params: { projectId: value.id },
        query: query.value,
        state,
      })
    : router.replace({ name: 'dashboard', state })
}

watch(() => [route.name, route.params.projectId], load, { immediate: true })
onScopeDispose(() => request?.abort())
</script>

<template>
  <AccessPageHeader
    :title="editing ? 'Editar proyecto' : 'Registrar proyecto'"
    description="Gestiona la clasificación, la cobertura y la información financiera y documental."
  />
  <div class="kt-container-fixed min-w-0">
    <div v-if="catalogPermissionMissing" class="kt-card p-5 text-sm" role="alert">
      Se requiere acceso al catálogo de instituciones para registrar un proyecto.
    </div>
    <div v-else-if="loading" class="kt-card p-5 text-sm text-muted-foreground" role="status">
      Cargando proyecto…
    </div>
    <div v-else-if="error" class="kt-card p-5" role="alert">
      <p class="text-sm text-destructive">
        {{ error.status === 404 ? 'No se encontró el proyecto.' : error.message }}
      </p>
      <div class="mt-3 flex flex-wrap gap-2">
        <button
          v-if="error.status !== 403 && error.status !== 404"
          class="kt-btn kt-btn-outline"
          type="button"
          @click="load"
        >
          Reintentar
        </button>
        <RouterLink :to="{ name: 'investment.projects.index', query }" class="kt-btn kt-btn-outline"
          >Volver a proyectos</RouterLink
        >
      </div>
    </div>
    <ProjectForm
      v-else
      :key="project?.id ?? 'new'"
      :project="project"
      @saved="saved"
      @cancel="cancel"
    />
  </div>
</template>
