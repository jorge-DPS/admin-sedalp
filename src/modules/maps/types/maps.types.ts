import type { GeoJsonProperties } from 'geojson'
import type { BoundaryLevel } from './boundaries.types'
import type { Region } from '@/modules/territory/types/territory.types'

export type MapRegion = Pick<Region, 'id' | 'name' | 'code' | 'active'>

export interface RegionBoundary {
  type: 'Feature'
  id: number
  geometry: { type: 'MultiPolygon'; coordinates: number[][][][] }
  properties: {
    region_id: number
    name: string
    code: string | null
    color?: string | null
    updated_at: string | null
  }
}

export interface RegionBoundaryCollection {
  type: 'FeatureCollection'
  features: RegionBoundary[]
}

export function mapFeatureId(
  properties: GeoJsonProperties | undefined,
  identity: BoundaryLevel | 'position',
): number | undefined {
  const id: unknown = properties?.[identity === 'position' ? 'position' : `${identity}_id`]
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : undefined
}
