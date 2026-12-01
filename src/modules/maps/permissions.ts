import { boundaryLevels } from './types/boundaries.types'

type HasPermission = (permission: string) => boolean

export function canViewBoundaries(has: HasPermission): boolean {
  return has('maps.view') && boundaryLevels.some(({ permission }) => has(permission + '.view'))
}

export function canViewTerritorialMap(has: HasPermission): boolean {
  return has('regions.view') || canViewBoundaries(has)
}

export function canImportBoundaries(has: HasPermission): boolean {
  return (
    (has('maps.create') || has('maps.update')) &&
    boundaryLevels.some(({ permission }) => has(permission + '.update'))
  )
}
