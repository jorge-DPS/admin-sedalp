interface TerritoryRecord {
  id: number
  name: string
  active: boolean
}

export function retainedInactiveTerritoryNames(
  original: TerritoryRecord[] = [],
  selected: number[],
): string[] {
  const selectedIds = new Set(selected)
  if (selectedIds.size === original.length && original.every(({ id }) => selectedIds.has(id))) {
    return []
  }

  return original.filter(({ id, active }) => !active && selectedIds.has(id)).map(({ name }) => name)
}
