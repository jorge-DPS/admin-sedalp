import type { investmentCatalogPages } from '../navigation'

export type InvestmentCatalog = (typeof investmentCatalogPages)[number]['catalog']
export type TrafficLight = 'green' | 'amber' | 'red'

export interface CatalogEntry {
  id: number
  name: string
  active: boolean
  code?: string | null
  traffic_light?: TrafficLight | null
}

export type CatalogSelectors = Record<InvestmentCatalog, CatalogEntry[]>
export type CatalogInput = Omit<CatalogEntry, 'id'>
