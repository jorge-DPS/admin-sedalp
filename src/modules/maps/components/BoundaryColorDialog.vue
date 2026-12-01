<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue'
import FormDialog from '@/components/ui/FormDialog.vue'
import { getApiError } from '@/shared/api/errors'
import { boundariesApi } from '../api/boundaries.api'
import type { BoundaryLevel, BoundaryTerritory } from '../types/boundaries.types'
import { mapColor } from './regionColors'

const props = defineProps<{ level: BoundaryLevel; territory: BoundaryTerritory }>()
const emit = defineEmits<{ saved: [territory: BoundaryTerritory]; close: [] }>()

const palette = [
  '#43976A',
  '#9467BD',
  '#D17836',
  '#3078B4',
  '#C34D67',
  '#508D36',
  '#725681',
  '#BC963A',
  '#369A9B',
  '#9D593B',
  '#4C70A4',
  '#B3669A',
] as const
const initialColor = mapColor(props.territory.color)?.toUpperCase() ?? ''
const dialog = ref<InstanceType<typeof FormDialog>>()
const input = ref<HTMLInputElement>()
const color = ref(initialColor)
const busy = ref(false)
const fieldError = ref('')
const error = ref('')
const id = useId()
const normalizedColor = computed(() => color.value.trim().toUpperCase())
const validColor = computed(() => !!mapColor(normalizedColor.value))
const dirty = computed(() => normalizedColor.value !== initialColor)
const previewColor = computed(() =>
  validColor.value ? normalizedColor.value : initialColor || palette[0],
)

function setColor(value: string): void {
  color.value = value
  fieldError.value = ''
  error.value = ''
}

async function submit(): Promise<void> {
  if (busy.value || !dirty.value) return
  fieldError.value = ''
  error.value = ''
  if (!validColor.value) {
    fieldError.value = 'Escribe un color hexadecimal de seis dígitos, como #3078B4.'
    await nextTick()
    input.value?.focus()
    return
  }
  busy.value = true
  try {
    const territory = await boundariesApi.updateColor(
      props.level,
      props.territory.id,
      normalizedColor.value,
    )
    emit('saved', territory)
  } catch (failure) {
    const result = getApiError(failure)
    fieldError.value = result.errors.color?.[0] ?? ''
    if (!fieldError.value) error.value = result.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <FormDialog
    ref="dialog"
    title="Editar color"
    :description="territory.name"
    :busy="busy"
    :dirty="dirty"
    @close="emit('close')"
  >
    <form class="space-y-4" novalidate @submit.prevent="submit">
      <fieldset class="space-y-3" :disabled="busy">
        <legend class="mb-2 text-sm font-medium">Paleta territorial</legend>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="option in palette"
            :key="option"
            type="button"
            class="kt-btn kt-btn-sm kt-btn-icon kt-btn-outline"
            :class="{ 'border-primary ring-1 ring-primary': normalizedColor === option }"
            :aria-label="'Elegir ' + option"
            :aria-pressed="normalizedColor === option"
            @click="setColor(option)"
          >
            <span
              class="size-4 rounded-full border border-black/15"
              :style="{ backgroundColor: option }"
              aria-hidden="true"
            />
          </button>
        </div>

        <div class="flex flex-wrap items-end gap-3">
          <label :for="id" class="block min-w-36 flex-1 space-y-1 text-sm">
            <span class="block font-medium">Color hexadecimal</span>
            <input
              :id="id"
              ref="input"
              :value="color"
              type="text"
              class="kt-input font-mono"
              spellcheck="false"
              autocomplete="off"
              maxlength="7"
              required
              placeholder="#3078B4"
              :aria-invalid="fieldError ? true : undefined"
              :aria-describedby="fieldError ? id + '-error' : undefined"
              @input="setColor(($event.target as HTMLInputElement).value)"
            />
          </label>
          <input
            type="color"
            :value="previewColor"
            aria-label="Selector de color personalizado"
            class="h-10 w-14 cursor-pointer rounded-md border border-input bg-background p-1"
            @input="setColor(($event.target as HTMLInputElement).value)"
          />
        </div>
        <p v-if="fieldError" :id="id + '-error'" role="alert" class="text-sm text-destructive">
          {{ fieldError }}
        </p>
      </fieldset>

      <div class="flex items-center gap-3 rounded-lg border border-input px-4 py-3">
        <span
          class="size-8 shrink-0 rounded-md border-2"
          :style="{ backgroundColor: previewColor + '33', borderColor: previewColor }"
          aria-hidden="true"
        />
        <div class="min-w-0">
          <p class="text-sm font-medium">Vista previa del límite</p>
          <p class="font-mono text-xs text-muted-foreground">{{ previewColor }}</p>
        </div>
      </div>

      <p
        v-if="error"
        role="alert"
        class="rounded-lg border border-destructive/25 p-3 text-sm text-destructive"
      >
        {{ error }}
      </p>
      <div class="flex flex-wrap justify-end gap-2 border-t border-input pt-4">
        <button
          type="button"
          class="kt-btn kt-btn-outline"
          :disabled="busy"
          @click="dialog?.requestClose()"
        >
          Cancelar
        </button>
        <button type="submit" class="kt-btn kt-btn-primary" :disabled="busy || !dirty">
          {{ busy ? 'Guardando…' : 'Guardar color' }}
        </button>
      </div>
    </form>
  </FormDialog>
</template>
