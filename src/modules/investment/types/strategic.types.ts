import type { BoundaryLevel } from '@/modules/maps/types/boundaries.types'
import type { BudgetAvailability } from '../api/budgets.api'
import type { ProjectCatalogEntry, ProjectFilters } from './project.types'

export interface StrategicInstitutionRecord {
  id: number
  name: string
  code: string | null
}

export type StrategicFilters = Pick<
  ProjectFilters,
  'region_id' | 'province_id' | 'municipality_id' | 'institution_id' | 'page' | 'per_page'
> & { fiscal_year: number }
export type StrategicMapLevel = BoundaryLevel | 'department'

export interface StrategicTerritory {
  level: BoundaryLevel
  id: number
  name: string
}

export interface StrategicMetrics {
  project_count: number
  total_cost: { known_amount_bob: string | null }
  annual_budget: { fiscal_year: number; known_amount_bob: string | null } | null
  conditions: { new_count: number }
}

export interface StrategicDistribution {
  category: { id: number | null; name: string; code: string | null; traffic_light: string | null }
  metrics: StrategicMetrics
}

export interface StrategicDistributions {
  institutions: StrategicDistribution[]
  project_statuses: StrategicDistribution[]
  strategic_axes: StrategicDistribution[]
  intervention_types: StrategicDistribution[]
}

export interface StrategicProject {
  id: number
  name: string
  short_name: string | null
  source_code: string | null
  sector: { id: number; name: string } | null
  project_status: Pick<ProjectCatalogEntry, 'name' | 'traffic_light'> | null
  municipalities: { id: number; name: string }[]
  total_cost_bob: string | null
  annual_budget: {
    fiscal_year: number
    recorded: boolean
    availability_status: BudgetAvailability | null
    amount_bob: string | null
  } | null
}

export interface StrategicTerritoryMetrics {
  territory: { id: number; name: string | null }
  metrics: StrategicMetrics
}
