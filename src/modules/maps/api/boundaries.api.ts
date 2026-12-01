import api from '@/services/api'
import type { DataResponse, PaginatedResponse } from '@/shared/api/types'
import { territoryApi } from '@/modules/territory/api/territory.api'
import type { TerritoryCatalogFilters } from '@/modules/territory/types/territory.types'
import { boundaryLevels } from '../types/boundaries.types'
import type {
  BoundaryFeature,
  BoundaryLevel,
  BoundaryPreview,
  BoundaryPreviewInput,
  BoundaryTerritory,
} from '../types/boundaries.types'
import type { MapLayer } from '../types/layers.types'
import { layersApi } from './layers.api'

const endpoint = '/admin/territorial-boundaries'

function catalogPath(level: BoundaryLevel) {
  return boundaryLevels.find(({ id }) => id === level)!.permission
}

export const boundariesApi = {
  catalog(
    level: BoundaryLevel,
    filters: TerritoryCatalogFilters = {},
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<BoundaryTerritory>> {
    return territoryApi[catalogPath(level)](filters, signal)
  },
  async layer(level: BoundaryLevel, signal?: AbortSignal): Promise<MapLayer | null> {
    let page = 1
    let last = 1
    do {
      const result = await layersApi.list('', page, signal, 100)
      const layer = result.data.find(
        (entry) => entry.kind === 'boundary' && entry.boundary_level === level,
      )
      if (layer) return layer
      last = result.meta.last_page
    } while (++page <= last)
    return null
  },
  async geometry(level: BoundaryLevel, id: number, signal?: AbortSignal) {
    return (await api.get<BoundaryFeature>(endpoint + '/' + level + '/' + id, { signal })).data
  },
  async updateColor(level: BoundaryLevel, id: number, color: string) {
    const { data } = await api.patch<DataResponse<BoundaryTerritory>>(
      '/admin/' + catalogPath(level) + '/' + id,
      { color },
    )
    return data.data
  },
  async preview(input: BoundaryPreviewInput, signal: AbortSignal) {
    const form = new FormData()
    form.append('file', input.file)
    form.append('level', input.level)
    form.append('mode', input.mode)
    if (input.mode === 'individual' && input.territoryId !== null) {
      form.append('territory_id', String(input.territoryId))
    }
    if (input.nameAttribute) form.append('name_attribute', input.nameAttribute)
    if (input.codeAttribute) form.append('code_attribute', input.codeAttribute)
    for (const [position, id] of Object.entries(input.matches)) {
      form.append('matches[' + position + ']', String(id))
    }
    const { data } = await api.post<DataResponse<BoundaryPreview>>(endpoint + '/preview', form, {
      timeout: 90000,
      signal,
    })
    return data.data
  },
  async confirm(file: File, token: string, signal: AbortSignal) {
    const form = new FormData()
    form.append('file', file)
    form.append('token', token)
    const { data } = await api.post<DataResponse<MapLayer>>(endpoint + '/import', form, {
      timeout: 90000,
      signal,
    })
    return data.data
  },
}
