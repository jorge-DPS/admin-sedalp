import api from '@/services/api'
import type { DataResponse, PaginatedResponse } from '@/shared/api/types'
import type {
  CatalogEntry,
  CatalogInput,
  CatalogSelectors,
  InvestmentCatalog,
} from '../types/catalogs.types'

const catalogsUrl = '/admin/investment/catalogs'

export const catalogsApi = {
  async selectors(signal?: AbortSignal): Promise<CatalogSelectors> {
    return (await api.get<DataResponse<CatalogSelectors>>(catalogsUrl, { signal })).data.data
  },
  async list(
    catalog: InvestmentCatalog,
    page = 1,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<CatalogEntry>> {
    return (
      await api.get<PaginatedResponse<CatalogEntry>>(catalogsUrl + '/' + catalog, {
        params: { page },
        signal,
      })
    ).data
  },
  async show(catalog: InvestmentCatalog, id: number, signal?: AbortSignal): Promise<CatalogEntry> {
    return (
      await api.get<DataResponse<CatalogEntry>>(catalogsUrl + '/' + catalog + '/' + id, { signal })
    ).data.data
  },
  async create(catalog: InvestmentCatalog, input: CatalogInput): Promise<CatalogEntry> {
    return (await api.post<DataResponse<CatalogEntry>>(catalogsUrl + '/' + catalog, input)).data
      .data
  },
  async update(
    catalog: InvestmentCatalog,
    id: number,
    input: Partial<CatalogInput>,
  ): Promise<CatalogEntry> {
    return (
      await api.patch<DataResponse<CatalogEntry>>(catalogsUrl + '/' + catalog + '/' + id, input)
    ).data.data
  },
}
