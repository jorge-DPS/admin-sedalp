import type { CatalogEntry } from './catalogs.types'

export interface SourceInput {
  institution_id: number
  source_type: string
  title: string
  provided_by_name?: string | null
  fiscal_year?: number | null
  document_reference?: string | null
  version_label?: string | null
  source_url?: string | null
  received_at?: string | null
  notes?: string | null
}

export interface InvestmentSource extends Required<SourceInput> {
  id: number
  institution?: CatalogEntry | null
  created_at: string | null
  updated_at: string | null
}

export interface SourceFilters {
  institution_id?: number
  fiscal_year?: number
  search?: string
  page?: number
  per_page?: number
  sort_by?: 'id' | 'title' | 'fiscal_year' | 'received_at' | 'created_at'
  sort_direction?: 'asc' | 'desc'
}
