<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import TerritoryPagination from '@/modules/territory/components/TerritoryPagination.vue'
import { useMunicipalities } from '@/modules/territory/composables/useMunicipalities'
import { useTerritoryCatalog } from '@/modules/territory/composables/useTerritoryCatalog'
import type { Municipality, Province } from '@/modules/territory/types/territory.types'
import { normalizedLabel } from '../utils/institutions'

interface Coverage {
  mainProvinceId: number | null
  provinceIds: number[]
  municipalityIds: number[]
}
const coverage = defineModel<Coverage>({ required: true })
const props = defineProps<{
  mainProvince?: Province | null
  initialProvinces?: Province[]
  initialMunicipalities?: Municipality[]
  errors: Record<string, string[]>
  historyWarnings: { province_ids: string; municipality_ids: string }
}>()
const retainedMainProvinceId = computed(() =>
  props.mainProvince?.active === false ? props.mainProvince.id : coverage.value.mainProvinceId,
)
const provinceLookup = useTerritoryCatalog(
  () => 'provinces',
  () => true,
)
const municipalityProvince = ref<number | null>(null)
const municipalityText = ref('')
const municipalitySearch = ref('')
const municipalityPage = ref(1)
const municipalityLookup = useMunicipalities(() => ({
  province_id: municipalityProvince.value ?? undefined,
  search: municipalitySearch.value,
  page: municipalityPage.value,
  per_page: 10,
  active: true,
}))
const municipalityRecords = ref(
  new Map<number, Municipality>((props.initialMunicipalities ?? []).map((item) => [item.id, item])),
)
const provinceRecords = computed(
  () =>
    new Map([
      ...(props.initialProvinces ?? []).map((item) => [item.id, item] as const),
      ...[
        ...municipalityRecords.value.values(),
        ...municipalityLookup.municipalities.value,
      ].flatMap((item) => (item.province ? [[item.province.id, item.province] as const] : [])),
      ...provinceLookup.items.value.map((item) => [item.id, item] as const),
    ]),
)
const selectedMunicipalities = computed(() =>
  coverage.value.municipalityIds.map((id) => ({
    id,
    name: municipalityRecords.value.get(id)?.name ?? 'Municipio #' + id,
    provinceId: municipalityRecords.value.get(id)?.province_id,
    active: municipalityRecords.value.get(id)?.active,
  })),
)
const derivedProvinceIds = computed(() => [
  ...new Set(
    selectedMunicipalities.value
      .map(({ provinceId }) => provinceId)
      .filter((id): id is number => id !== undefined),
  ),
])
const effectiveProvinceIds = computed(() =>
  [...new Set([...coverage.value.provinceIds, ...derivedProvinceIds.value])].sort((left, right) =>
    provinceLabel(left).localeCompare(provinceLabel(right), 'es-BO'),
  ),
)
const municipalityGroups = computed(() => {
  const groups = new Map<number, Municipality[]>()
  for (const item of municipalityLookup.municipalities.value) {
    const group = groups.get(item.province_id)
    if (group) group.push(item)
    else groups.set(item.province_id, [item])
  }
  return [...groups.entries()].sort(([left], [right]) =>
    provinceLabel(left).localeCompare(provinceLabel(right), 'es-BO'),
  )
})
const provinceText = ref('')
const filteredProvinces = computed(() =>
  provinceLookup.items.value.filter((item) =>
    normalizedLabel(item.name).includes(normalizedLabel(provinceText.value)),
  ),
)
const provinceErrors = computed(() =>
  Object.entries(props.errors)
    .filter(([field]) => field === 'province_ids' || field.startsWith('province_ids.'))
    .flatMap(([, messages]) => messages),
)
const municipalityErrors = computed(() =>
  Object.entries(props.errors)
    .filter(([field]) => field === 'municipality_ids' || field.startsWith('municipality_ids.'))
    .flatMap(([, messages]) => messages),
)

function provinceLabel(id: number) {
  const item = provinceRecords.value.get(id)
  return item ? item.name + (item.active ? '' : ' (inactiva)') : 'Provincia #' + id
}
function toggleProvince(id: number, selected: boolean) {
  const ids = coverage.value.provinceIds
  coverage.value = {
    ...coverage.value,
    provinceIds: selected ? [...new Set([...ids, id])] : ids.filter((item) => item !== id),
  }
}
function toggleMunicipality(item: Municipality, selected: boolean) {
  if (selected) municipalityRecords.value.set(item.id, item)
  const ids = coverage.value.municipalityIds
  coverage.value = {
    ...coverage.value,
    municipalityIds: selected
      ? [...new Set([...ids, item.id])]
      : ids.filter((id) => id !== item.id),
  }
}
function removeMunicipality(id: number) {
  coverage.value = {
    ...coverage.value,
    municipalityIds: coverage.value.municipalityIds.filter((item) => item !== id),
  }
}
function applyMunicipalSearch() {
  municipalityPage.value = 1
  municipalitySearch.value = municipalityText.value.trim()
}
watch(
  municipalityProvince,
  () => {
    municipalityPage.value = 1
  },
  { flush: 'sync' },
)
</script>

<template>
  <div class="space-y-4">
    <label class="block space-y-1.5 text-sm font-medium text-mono">
      <span>Provincia principal informada por la fuente</span>
      <select
        :value="coverage.mainProvinceId ?? ''"
        name="main_province_id"
        class="kt-select w-full text-foreground sm:max-w-sm"
        :disabled="
          !provinceLookup.permitted.value ||
          provinceLookup.loading.value ||
          Boolean(provinceLookup.error.value)
        "
        :aria-invalid="Boolean(errors.main_province_id?.length)"
        @change="
          coverage = {
            ...coverage,
            mainProvinceId: Number(($event.target as HTMLSelectElement).value) || null,
          }
        "
      >
        <option value="">Sin provincia principal</option>
        <option
          v-if="
            retainedMainProvinceId !== null &&
            !provinceLookup.items.value.some((item) => item.id === retainedMainProvinceId)
          "
          :value="retainedMainProvinceId"
        >
          {{ mainProvince?.name ?? 'Provincia #' + retainedMainProvinceId
          }}{{ mainProvince?.active === false ? ' (inactiva)' : '' }}
        </option>
        <option v-for="item in provinceLookup.items.value" :key="item.id" :value="item.id">
          {{ item.name }}
        </option>
      </select>
      <span
        v-if="mainProvince?.active === false && coverage.mainProvinceId === mainProvince.id"
        class="block text-sm text-muted-foreground"
      >
        Puedes conservar la provincia principal histórica. Si la cambias, selecciona una activa o
        déjala sin asignar.
      </span>
      <span v-if="errors.main_province_id?.length" class="block text-destructive">{{
        errors.main_province_id[0]
      }}</span>
    </label>
    <div class="grid min-w-0 gap-4 lg:grid-cols-2">
      <fieldset class="min-w-0 space-y-3 rounded-lg border border-border p-4">
        <legend class="px-1 text-sm font-semibold text-mono">
          Provincias beneficiadas explícitas
        </legend>
        <p class="text-xs text-muted-foreground">
          Agrega aquí las provincias declaradas por la fuente. Los municipios aportan su provincia
          automáticamente.
        </p>
        <p
          v-if="historyWarnings.province_ids && !provinceErrors.length"
          role="status"
          class="text-sm text-destructive"
        >
          {{ historyWarnings.province_ids }}
        </p>
        <div
          v-if="coverage.provinceIds.length"
          class="flex flex-wrap gap-2"
          aria-label="Provincias seleccionadas"
        >
          <button
            v-for="id in coverage.provinceIds"
            :key="id"
            type="button"
            class="kt-btn kt-btn-sm kt-btn-outline max-w-full whitespace-normal"
            :disabled="!provinceLookup.permitted.value"
            :aria-label="'Quitar ' + provinceLabel(id)"
            @click="toggleProvince(id, false)"
          >
            {{ provinceLabel(id) }} <i class="ki-filled ki-cross" aria-hidden="true" />
          </button>
        </div>
        <p v-if="!provinceLookup.permitted.value" class="text-sm text-muted-foreground">
          No tienes permiso para consultar provincias.
        </p>
        <p
          v-else-if="provinceLookup.loading.value"
          class="text-sm text-muted-foreground"
          role="status"
        >
          Cargando provincias…
        </p>
        <div
          v-else-if="provinceLookup.error.value"
          role="alert"
          class="space-y-2 text-sm text-destructive"
        >
          <p>{{ provinceLookup.error.value.message }}</p>
          <button
            type="button"
            class="kt-btn kt-btn-sm kt-btn-outline"
            @click="provinceLookup.reload"
          >
            Reintentar provincias
          </button>
        </div>
        <template v-else>
          <label class="block space-y-1.5 text-sm font-medium text-mono">
            <span>Buscar provincia beneficiada</span>
            <input
              v-model="provinceText"
              type="search"
              maxlength="150"
              class="kt-input w-full text-foreground"
              @keydown.enter.prevent
            />
          </label>
          <p v-if="!filteredProvinces.length" class="text-sm text-muted-foreground">
            No se encontraron provincias.
          </p>
          <div v-else class="grid max-h-48 gap-2 overflow-y-auto">
            <label
              v-for="item in filteredProvinces"
              :key="item.id"
              class="flex min-w-0 items-start gap-2 text-sm text-mono"
            >
              <input
                type="checkbox"
                class="kt-checkbox shrink-0"
                :checked="coverage.provinceIds.includes(item.id)"
                @change="toggleProvince(item.id, ($event.target as HTMLInputElement).checked)"
              />
              <span>{{ item.name }}</span>
            </label>
          </div>
        </template>
        <p
          v-if="provinceErrors.length"
          role="alert"
          tabindex="-1"
          aria-invalid="true"
          class="text-sm text-destructive"
        >
          {{ provinceErrors.join(' ') }}
        </p>
      </fieldset>

      <fieldset class="min-w-0 space-y-3 rounded-lg border border-border p-4">
        <legend class="px-1 text-sm font-semibold text-mono">Municipios beneficiados</legend>
        <p
          v-if="historyWarnings.municipality_ids && !municipalityErrors.length"
          role="status"
          class="text-sm text-destructive"
        >
          {{ historyWarnings.municipality_ids }}
        </p>
        <div
          v-if="selectedMunicipalities.length"
          class="flex flex-wrap gap-2"
          aria-label="Municipios seleccionados"
        >
          <button
            v-for="item in selectedMunicipalities"
            :key="item.id"
            type="button"
            class="kt-btn kt-btn-sm kt-btn-outline max-w-full whitespace-normal"
            :disabled="!municipalityLookup.permitted.value"
            :aria-label="'Quitar ' + item.name"
            @click="removeMunicipality(item.id)"
          >
            {{ item.name }}{{ item.active === false ? ' (inactivo)' : '' }}
            <i class="ki-filled ki-cross" aria-hidden="true" />
          </button>
        </div>
        <p v-if="!municipalityLookup.permitted.value" class="text-sm text-muted-foreground">
          No tienes permiso para consultar municipios.
        </p>
        <template v-else>
          <label
            v-if="provinceLookup.permitted.value"
            class="block space-y-1.5 text-sm font-medium text-mono"
          >
            <span>Filtrar municipios por provincia</span>
            <select
              v-model="municipalityProvince"
              class="kt-select w-full text-foreground"
              :disabled="provinceLookup.loading.value || Boolean(provinceLookup.error.value)"
            >
              <option :value="null">Todas las provincias</option>
              <option v-for="item in provinceLookup.items.value" :key="item.id" :value="item.id">
                {{ item.name }}
              </option>
            </select>
          </label>
          <div class="flex flex-wrap items-end gap-2">
            <label class="min-w-0 grow space-y-1.5 text-sm font-medium text-mono">
              <span>Buscar municipios beneficiados</span>
              <input
                v-model="municipalityText"
                type="search"
                maxlength="150"
                class="kt-input w-full text-foreground"
                @keydown.enter.prevent="applyMunicipalSearch"
              />
            </label>
            <button type="button" class="kt-btn kt-btn-outline" @click="applyMunicipalSearch">
              Buscar municipios
            </button>
          </div>
          <p
            v-if="municipalityLookup.loading.value"
            role="status"
            class="text-sm text-muted-foreground"
          >
            Cargando municipios…
          </p>
          <div
            v-else-if="municipalityLookup.error.value"
            role="alert"
            class="space-y-2 text-sm text-destructive"
          >
            <p>{{ municipalityLookup.error.value.message }}</p>
            <button
              type="button"
              class="kt-btn kt-btn-sm kt-btn-outline"
              @click="municipalityLookup.reload"
            >
              Reintentar municipios
            </button>
          </div>
          <p
            v-else-if="!municipalityLookup.municipalities.value.length"
            class="text-sm text-muted-foreground"
          >
            No se encontraron municipios.
          </p>
          <div
            v-else
            class="max-h-56 space-y-3 overflow-y-auto rounded-md border border-input p-2.5"
            role="region"
            aria-label="Municipios por provincia"
            tabindex="0"
          >
            <div v-for="[provinceId, items] in municipalityGroups" :key="provinceId">
              <p class="mb-1 px-2 text-xs font-semibold text-muted-foreground">
                {{ provinceLabel(provinceId) }}
              </p>
              <label
                v-for="item in items"
                :key="item.id"
                class="flex min-h-9 min-w-0 cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm text-mono hover:bg-secondary"
              >
                <input
                  type="checkbox"
                  class="kt-checkbox shrink-0"
                  :checked="coverage.municipalityIds.includes(item.id)"
                  @change="toggleMunicipality(item, ($event.target as HTMLInputElement).checked)"
                />
                <span class="min-w-0 break-words">{{ item.name }}</span>
              </label>
            </div>
          </div>
          <TerritoryPagination
            :meta="municipalityLookup.meta.value"
            :loading="municipalityLookup.loading.value"
            label="Paginación de municipios beneficiados"
            @page="municipalityPage = $event"
          />
        </template>
        <p
          v-if="municipalityErrors.length"
          role="alert"
          tabindex="-1"
          aria-invalid="true"
          class="text-sm text-destructive"
        >
          {{ municipalityErrors.join(' ') }}
        </p>
      </fieldset>
    </div>
    <div class="rounded-lg border border-input bg-secondary/25 p-4">
      <h3 class="text-sm font-semibold text-mono">Cobertura territorial efectiva</h3>
      <p
        v-if="!effectiveProvinceIds.length && !selectedMunicipalities.length"
        class="mt-1 text-sm text-muted-foreground"
      >
        Selecciona municipios beneficiados o registra una provincia explícita.
      </p>
      <template v-else>
        <p class="mt-1 text-sm text-muted-foreground" role="status">
          {{ effectiveProvinceIds.length }}
          {{ effectiveProvinceIds.length === 1 ? 'provincia' : 'provincias' }} ·
          {{ selectedMunicipalities.length }}
          {{ selectedMunicipalities.length === 1 ? 'municipio' : 'municipios' }}
        </p>
        <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          <li
            v-for="id in effectiveProvinceIds"
            :key="id"
            class="flex flex-wrap items-center gap-1.5"
          >
            {{ provinceLabel(id) }}
            <span
              v-if="coverage.provinceIds.includes(id)"
              class="kt-badge kt-badge-sm kt-badge-outline"
              >Explícita</span
            >
            <span
              v-if="derivedProvinceIds.includes(id)"
              class="kt-badge kt-badge-sm kt-badge-outline"
              >Por municipios</span
            >
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>
