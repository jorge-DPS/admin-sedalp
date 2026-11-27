import api from '@/services/api'
import type { DataResponse, PaginatedResponse } from '@/shared/api/types'
import type { InvestmentSource } from '../types/sources.types'

export type BudgetAvailability = 'reported' | 'not_available'

interface BudgetAmount {
  availability_status: BudgetAvailability
  amount_bob: string | null
  investment_source_id?: number | null
  source_reference?: string | null
  funding_source?: string | null
}

export interface BudgetInput extends BudgetAmount {
  fiscal_year: number
  verified_at?: string | null
  notes?: string | null
}

export interface RevisionInput extends BudgetAmount {
  effective_date?: string | null
  reason?: string | null
}

export interface Budget extends Required<BudgetInput> {
  id: number
  project_id: number
  investment_source?: InvestmentSource | null
  revisions_count?: number
  created_at: string | null
  updated_at: string | null
}

export interface BudgetRevision {
  id: number
  project_budget_id: number
  revision_number: number
  previous_amount_bob: string | null
  new_amount_bob: string | null
  previous_availability_status: BudgetAvailability
  new_availability_status: BudgetAvailability
  previous_investment_source_id: number | null
  investment_source_id: number | null
  previous_investment_source?: InvestmentSource | null
  investment_source?: InvestmentSource | null
  previous_source_reference: string | null
  source_reference: string | null
  previous_funding_source: string | null
  new_funding_source: string | null
  reason: string | null
  effective_date: string | null
  created_at: string | null
  updated_at: string | null
}

function budgetsUrl(projectId: number) {
  return '/admin/investment/projects/' + projectId + '/budgets'
}

export const budgetsApi = {
  async list(
    projectId: number,
    page: number,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<Budget>> {
    return (
      await api.get<PaginatedResponse<Budget>>(budgetsUrl(projectId), { params: { page }, signal })
    ).data
  },
  async show(projectId: number, budgetId: number, signal?: AbortSignal): Promise<Budget> {
    return (await api.get<DataResponse<Budget>>(budgetsUrl(projectId) + '/' + budgetId, { signal }))
      .data.data
  },
  async create(projectId: number, input: BudgetInput): Promise<Budget> {
    return (await api.post<DataResponse<Budget>>(budgetsUrl(projectId), input)).data.data
  },
  async revisions(
    projectId: number,
    budgetId: number,
    page: number,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<BudgetRevision>> {
    const url = budgetsUrl(projectId) + '/' + budgetId + '/revisions'
    return (await api.get<PaginatedResponse<BudgetRevision>>(url, { params: { page }, signal }))
      .data
  },
  async revise(projectId: number, budgetId: number, input: RevisionInput): Promise<Budget> {
    const url = budgetsUrl(projectId) + '/' + budgetId + '/revisions'
    return (await api.post<DataResponse<Budget>>(url, input)).data.data
  },
}
