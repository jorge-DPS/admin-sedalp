export type StrategicInstitution = 'GADLP' | 'ABC'

export function normalizedLabel(value: string): string {
  return value
    .trim()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es-BO')
}

export function strategicInstitution(
  entry?: { code?: string | null; name: string } | null,
): StrategicInstitution | null {
  const code = entry?.code?.trim().toUpperCase()
  if (code === 'GADLP' || code === 'ABC') return code
  const name = normalizedLabel(entry?.name ?? '')
  if (name === 'gadlp' || name === 'gobierno autonomo departamental de la paz') return 'GADLP'
  if (name === 'abc' || name === 'administradora boliviana de carreteras') return 'ABC'
  return null
}
