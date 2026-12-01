<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import L from 'leaflet'
import type { Feature, GeoJsonProperties } from 'geojson'
import 'leaflet/dist/leaflet.css'
import './mapInteractions.css'
import { mapFeatureId, type RegionBoundary } from '../types/maps.types'
import type { BoundaryLevel } from '../types/boundaries.types'
import type { MapCollection } from '../types/layers.types'
import { mapColor, regionColor } from './regionColors'

const props = defineProps<{
  boundary?: RegionBoundary
  collection?: MapCollection
  label?: string
  identity?: BoundaryLevel | 'position'
  selectedId?: number | null
  colors?: Readonly<Record<number, string | null>>
  visibleIds?: ReadonlySet<number>
}>()
const emit = defineEmits<{ select: [id: number] }>()
const mapLabel = computed(
  () => props.label || props.boundary?.properties.name || 'Capa cartográfica',
)
const container = useTemplateRef<HTMLDivElement>('container')
const showBoundary = shallowRef(true)
const mapError = shallowRef('')
const tileError = shallowRef(false)
const featureLayers = new Map<number, { feature: Feature; layer: L.Layer }[]>()
let map: L.Map | null = null
let boundaryLayer: L.GeoJSON | null = null
let observer: ResizeObserver | null = null

function fitBoundary(): void {
  const bounds = boundaryLayer?.getBounds()
  if (bounds?.isValid()) map?.fitBounds(bounds, { padding: [28, 28], maxZoom: 13, animate: false })
}

function focusFeature(id: number): void {
  if (!map || (props.visibleIds && !props.visibleIds.has(id))) return

  const bounds = L.latLngBounds([])
  for (const { layer } of featureLayers.get(id) ?? []) {
    if (layer instanceof L.Polyline || layer instanceof L.FeatureGroup) {
      bounds.extend(layer.getBounds())
    } else if (layer instanceof L.CircleMarker) {
      bounds.extend(layer.getLatLng())
    }
  }
  if (!bounds.isValid()) return
  showBoundary.value = true
  map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13, animate: false })
}

function featureId(properties?: GeoJsonProperties): number | undefined {
  return props.identity ? mapFeatureId(properties, props.identity) : undefined
}

function featureStyle(feature?: Feature): L.PathOptions {
  const id = featureId(feature?.properties)
  const catalogColor = props.identity ? mapColor(feature?.properties?.color) : undefined
  const fallback = props.identity === 'region' && id !== undefined ? regionColor(id) : '#A78A48'
  const color =
    (id === undefined ? undefined : mapColor(props.colors?.[id])) ?? catalogColor ?? fallback
  const selected = id !== undefined && id === props.selectedId
  const polygon = feature?.geometry.type === 'Polygon' || feature?.geometry.type === 'MultiPolygon'

  return {
    className: polygon ? 'region-polygon' : '',
    color,
    weight: selected ? 4 : 3,
    fillColor: color,
    fillOpacity: selected ? 0.4 : 0.2,
  }
}

function updateFeatureStyle(id: number): void {
  for (const { feature, layer } of featureLayers.get(id) ?? []) {
    if (layer instanceof L.Path || layer instanceof L.FeatureGroup) {
      layer.setStyle(featureStyle(feature))
    }
  }
}

function syncVisibility(): void {
  if (!boundaryLayer) return
  for (const [id, entries] of featureLayers) {
    const visible = !props.visibleIds || props.visibleIds.has(id)
    for (const { layer } of entries) {
      if (visible && !boundaryLayer.hasLayer(layer)) boundaryLayer.addLayer(layer)
      if (!visible && boundaryLayer.hasLayer(layer)) boundaryLayer.removeLayer(layer)
    }
  }
}

function renderBoundary(): void {
  if (!map) return
  boundaryLayer?.remove()
  boundaryLayer = null
  featureLayers.clear()
  mapError.value = ''
  try {
    boundaryLayer = L.geoJSON(props.collection || props.boundary, {
      style: featureStyle,
      filter: (feature) => !props.visibleIds || featureId(feature.properties) !== undefined,
      pointToLayer: (_feature, latlng) =>
        L.circleMarker(latlng, {
          radius: 7,
          color: '#1D2532',
          fillColor: '#A78A48',
          fillOpacity: 0.85,
        }),
      onEachFeature(feature, layer) {
        const label = document.createElement('span')
        label.textContent =
          typeof feature.properties?.name === 'string' ? feature.properties.name : mapLabel.value
        layer.bindTooltip(label)

        const id = featureId(feature.properties)
        if (id === undefined) return
        const entries = featureLayers.get(id) ?? []
        entries.push({ feature, layer })
        featureLayers.set(id, entries)
        layer.on('click', () => emit('select', id))
      },
    })
    if (!boundaryLayer.getBounds().isValid()) {
      throw new Error('La capa no contiene geometrías válidas.')
    }
    syncVisibility()
    if (showBoundary.value) boundaryLayer.addTo(map)
    fitBoundary()
  } catch {
    boundaryLayer?.remove()
    boundaryLayer = null
    featureLayers.clear()
    mapError.value = 'No fue posible dibujar esta capa.'
  }
}

onMounted(() => {
  if (!container.value) return
  map = L.map(container.value, { scrollWheelZoom: !props.visibleIds }).setView([-16.5, -68.15], 9)
  const tiles = L.tileLayer(
    import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    {
      maxZoom: 19,
      attribution:
        import.meta.env.VITE_MAP_TILE_ATTRIBUTION ||
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    },
  ).addTo(map)
  tiles.on('tileerror', () => {
    tileError.value = true
  })
  L.control.scale({ imperial: false }).addTo(map)
  renderBoundary()
  observer = new ResizeObserver(() => {
    map?.invalidateSize({ pan: false, animate: false })
    if (!props.identity) fitBoundary()
  })
  observer.observe(container.value)
})

watch(() => [props.boundary, props.collection, props.identity], renderBoundary)
watch(() => props.visibleIds && [...props.visibleIds], syncVisibility)
watch(
  () => props.selectedId,
  (selected, previous) => {
    if (previous != null) updateFeatureStyle(previous)
    if (selected != null) updateFeatureStyle(selected)
  },
)
watch(
  () => ({ ...props.colors }),
  (colors, previous) => {
    for (const id of featureLayers.keys()) {
      if (colors?.[id] !== previous?.[id]) updateFeatureStyle(id)
    }
  },
)
watch(showBoundary, (visible) => {
  if (!map || !boundaryLayer) return
  if (visible) boundaryLayer.addTo(map)
  else boundaryLayer.remove()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  map?.remove()
  map = null
  featureLayers.clear()
})

defineExpose({ fitBoundary, focusFeature })
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-input bg-background">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-input p-4">
      <label v-if="!visibleIds" class="flex items-center gap-2 text-sm text-foreground">
        <input v-model="showBoundary" type="checkbox" class="kt-checkbox" />
        Mostrar capa
      </label>
      <button
        type="button"
        class="kt-btn kt-btn-sm kt-btn-outline"
        :disabled="visibleIds?.size === 0"
        @click="fitBoundary"
      >
        Ajustar a la capa
      </button>
    </div>
    <p v-if="mapError" role="alert" class="p-4 text-sm text-destructive">{{ mapError }}</p>
    <p v-if="tileError" role="status" class="bg-secondary p-3 text-sm text-secondary-foreground">
      El mapa base no está disponible. Puedes seguir consultando la capa.
    </p>
    <div ref="container" class="map-preview" role="region" :aria-label="'Mapa de ' + mapLabel" />
    <div
      class="flex flex-wrap items-center gap-2 border-t border-input px-4 py-3 text-xs text-secondary-foreground"
    >
      <span
        v-if="!identity"
        class="inline-block h-2.5 w-2.5 rounded-full bg-primary"
        aria-hidden="true"
      />
      {{ mapLabel }}
      <span class="ms-auto">Arrastra para moverte · Usa + y − para acercar o alejar</span>
    </div>
  </div>
</template>

<style scoped>
.map-preview {
  height: clamp(360px, 60vh, 680px);
  width: 100%;
  z-index: 0;
  background: #e8edf0;
}
</style>
