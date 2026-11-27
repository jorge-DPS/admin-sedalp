import api from '@/services/api'
import type { DataResponse, PaginatedResponse } from '@/shared/api/types'
import type { InvestmentSource, SourceFilters, SourceInput } from '../types/sources.types'

const sourcesUrl = '/admin/investment/sources'

export const sourcesApi = {
  async list(
    params: SourceFilters = {},
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<InvestmentSource>> {
    return (await api.get<PaginatedResponse<InvestmentSource>>(sourcesUrl, { params, signal })).data
  },
  async show(id: number, signal?: AbortSignal): Promise<InvestmentSource> {
    return (await api.get<DataResponse<InvestmentSource>>(sourcesUrl + '/' + id, { signal })).data
      .data
  },
  async create(input: SourceInput): Promise<InvestmentSource> {
    return (await api.post<DataResponse<InvestmentSource>>(sourcesUrl, input)).data.data
  },
  async update(id: number, input: Partial<SourceInput>): Promise<InvestmentSource> {
    return (await api.patch<DataResponse<InvestmentSource>>(sourcesUrl + '/' + id, input)).data.data
  },
}
