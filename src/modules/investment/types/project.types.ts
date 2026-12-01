import type { Municipality, Province } from '@/modules/territory/types/territory.types'
import type { BudgetAvailability } from '../api/budgets.api'
import type { InvestmentSource } from './sources.types'

export interface ProjectPayload {
  institution_id: number
  name: string
  sector_id?: number | null
  strategic_axis_id?: number | null
  intervention_type_id?: number | null
  project_status_id?: number | null
  main_province_id?: number | null
  primary_investment_source_id?: number | null
  source_code?: string | null
  short_name?: string | null
  executing_unit?: string | null
  cycle_phase?: string | null
  project_condition?: 'new' | 'continuing' | null
  condition_origin?: 'declared' | 'inferred' | null
  original_status?: string | null
  territorial_scope?: string | null
  total_cost_bob?: string | null
  funding_source?: string | null
  source_reference?: string | null
  source_year?: number | null
  province_ids?: number[]
  municipality_ids?: number[]
}

type ProjectValues = Omit<Required<ProjectPayload>, 'province_ids' | 'municipality_ids'>
export interface ProjectCatalogEntry {
  id: number
  name: string
  active: boolean
  code?: string | null
  traffic_light?: string | null
}

export interface ProjectAnnualBudget {
  fiscal_year: number
  recorded: boolean
  availability_status: BudgetAvailability | null
  amount_bob: string | null
}

export interface Project extends ProjectValues {
  id: number
  published_at: string | null
  is_published: boolean
  annual_budget?: ProjectAnnualBudget | null
  institution?: ProjectCatalogEntry | null
  sector?: ProjectCatalogEntry | null
  strategic_axis?: ProjectCatalogEntry | null
  intervention_type?: ProjectCatalogEntry | null
  project_status?: ProjectCatalogEntry | null
  main_province?: Province | null
  primary_investment_source?: Pick<InvestmentSource, 'id' | 'title' | 'institution_id'> | null
  provinces?: Province[]
  municipalities?: Municipality[]
  created_at: string | null
  updated_at: string | null
}

export type ProjectSort =
  'id' | 'name' | 'source_code' | 'source_year' | 'total_cost_bob' | 'created_at' | 'updated_at'

export interface ProjectFilters {
  institution_id?: number
  sector_id?: number
  strategic_axis_id?: number
  intervention_type_id?: number
  project_status_id?: number
  province_id?: number
  municipality_id?: number
  region_id?: number
  region_date?: string
  source_year?: number
  fiscal_year?: number
  search?: string
  page?: number
  per_page?: number
  sort_by?: ProjectSort
  sort_direction?: 'asc' | 'desc'
}
