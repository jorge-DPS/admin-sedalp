import type { Feature, MultiPolygon } from 'geojson'

export const boundaryLevels = [
  { id: 'region', label: 'Regionales', singular: 'Región', permission: 'regions' },
  { id: 'province', label: 'Provinciales', singular: 'Provincia', permission: 'provinces' },
  { id: 'municipality', label: 'Municipales', singular: 'Municipio', permission: 'municipalities' },
] as const

export type BoundaryLevel = (typeof boundaryLevels)[number]['id']
export type BoundaryMode = 'complete' | 'individual'
export type BoundaryMatchStatus = 'automatic' | 'manual' | 'unmatched' | 'ambiguous' | 'conflict'

interface TerritoryName {
  id: number
  name: string
}

export interface BoundaryTerritory extends TerritoryName {
  active: boolean
  color?: string | null
  code?: string | null
  official_code?: string | null
  region?: TerritoryName | null
  province?: TerritoryName | null
}

export interface BoundaryProperties {
  position?: number
  name: string
  color?: string | null
  code?: string | null
  official_code?: string | null
  region_id?: number
  region_name?: string
  province_id?: number
  province_name?: string
  municipality_id?: number
  source_properties?: Record<string, unknown>
}

export type BoundaryFeature = Feature<MultiPolygon, BoundaryProperties>

export interface BoundaryPreviewInput {
  file: File
  level: BoundaryLevel
  mode: BoundaryMode
  territoryId: number | null
  nameAttribute: string
  codeAttribute: string
  matches: Record<number, number>
}

export interface BoundaryPreviewTerritory {
  position: number
  status: BoundaryMatchStatus
  source_name: string | null
  source_code: string | null
  territory_id: number | null
  name: string | null
  code: string | null
  color: string | null
  warnings: string[]
  geometry: MultiPolygon | null
}

interface CandidateIssue {
  position: number
  candidate_ids: number[]
}

export interface BoundaryPreviewIssues {
  attributes: Partial<Record<'name_attribute' | 'code_attribute', string>> | []
  unmatched: CandidateIssue[]
  ambiguous: CandidateIssue[]
  conflicts: CandidateIssue[]
  source_codes: {
    code: string | null
    positions: number[]
    reason: 'invalid_format' | 'duplicate_code'
  }[]
  duplicates: { territory_id: number; positions: number[] }[]
  missing: { territory_id: number; name: string }[]
  invalid_matches: { position: number; territory_id: number; reason?: string }[]
  invalid_geometries: { position: number; message: string }[]
  territorial_discrepancies: {
    position: number
    territory_id: number
    level: BoundaryLevel
    source_name: string
    catalog_id: number
    catalog_name: string
  }[]
}

export interface BoundaryPreview {
  level: BoundaryLevel
  mode: BoundaryMode
  territory_id: number | null
  attributes: Record<string, string[]> | []
  name_attribute: string | null
  code_attribute: string | null
  summary: {
    feature_count: number
    position_count: number
    srid: number
    source_srid: number | null
    source_crs: string | null
    unique_territory_count: number
    automatic_count: number
    manual_count: number
    expected_count: number
    individual_target_valid: boolean
  }
  territories: BoundaryPreviewTerritory[]
  issues: BoundaryPreviewIssues
  can_confirm: boolean
  source_filename: string
  expected_version_id: number | null
  token: string | null
}
