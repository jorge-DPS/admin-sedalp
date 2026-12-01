import type { Project } from '../types/project.types'

export function effectiveProjectProvinces(project: Pick<Project, 'provinces' | 'municipalities'>) {
  const coverage = new Map<
    number,
    { id: number; name: string; explicit: boolean; derived: boolean }
  >()
  for (const province of project.provinces ?? []) {
    coverage.set(province.id, {
      id: province.id,
      name: province.name,
      explicit: true,
      derived: false,
    })
  }
  for (const { province_id: id, province } of project.municipalities ?? []) {
    const known = coverage.get(id)
    if (known) known.derived = true
    else
      coverage.set(id, {
        id,
        name: province?.name ?? 'Provincia #' + id,
        explicit: false,
        derived: true,
      })
  }
  return [...coverage.values()].sort((a, b) => a.name.localeCompare(b.name, 'es-BO'))
}
