import api from '@/services/api'
import type { DataResponse, PaginatedResponse } from '@/shared/api/types'
import type { MapCollection } from '@/modules/maps/types/layers.types'
import type { BoundaryLevel } from '@/modules/maps/types/boundaries.types'
import type {
  StrategicDistributions,
  StrategicFilters,
  StrategicInstitutionRecord,
  StrategicMetrics,
  StrategicTerritoryMetrics,
  StrategicProject,
} from '../types/strategic.types'

const endpoint = '/public/investment'

export const strategicApi = {
  async institutions(signal: AbortSignal) {
    const institutions: StrategicInstitutionRecord[] = []
    let page = 1
    let lastPage = 1
    do {
      const { data } = await api.get<PaginatedResponse<StrategicInstitutionRecord>>(
        endpoint + '/institutions',
        { params: { page, per_page: 50 }, signal },
      )
      institutions.push(...data.data)
      lastPage = data.meta.last_page
    } while (++page <= lastPage && !signal.aborted)
    return institutions
  },
  async dashboard(params: StrategicFilters, signal: AbortSignal) {
    const { data } = await api.get<DataResponse<StrategicMetrics>>(endpoint + '/dashboard', {
      params,
      signal,
    })
    return data.data
  },
  async distributions(params: StrategicFilters, signal: AbortSignal) {
    const { data } = await api.get<DataResponse<StrategicDistributions>>(
      endpoint + '/distributions',
      { params, signal },
    )
    return data.data
  },
  async projects(params: StrategicFilters, signal: AbortSignal) {
    return (
      await api.get<PaginatedResponse<StrategicProject>>(endpoint + '/projects', { params, signal })
    ).data
  },
  async territories(level: BoundaryLevel, params: StrategicFilters, signal: AbortSignal) {
    return (
      await api.get<PaginatedResponse<StrategicTerritoryMetrics>>(
        endpoint + '/territories/' + (level === 'municipality' ? 'municipalities' : level + 's'),
        { params, signal },
      )
    ).data
  },
  async boundaries(level: BoundaryLevel, signal: AbortSignal) {
    return (await api.get<MapCollection>('/public/' + level + '-boundaries', { signal })).data
  },
}
