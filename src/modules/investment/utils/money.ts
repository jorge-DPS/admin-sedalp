const moneyPattern = /^(\d{1,16})(?:[.,](\d{1,2}))?$/
const bolivianos = new Intl.NumberFormat('es-BO', {
  style: 'currency',
  currency: 'BOB',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function normalizeMoney(input: string): string | null {
  const value = input.trim()
  if (!value) return null

  const match = moneyPattern.exec(value)
  if (!match) {
    throw new Error(
      'Escribe un importe positivo o cero, con hasta 16 enteros y 2 decimales, sin separador de miles.',
    )
  }

  const integer = BigInt(match[1]).toString()
  return integer + '.' + (match[2] ?? '').padEnd(2, '0')
}

export function formatMoney(value: string | null): string {
  if (value === null) return 'N/D'

  const [integer, fraction = ''] = value.split('.')
  return bolivianos
    .formatToParts(BigInt(integer))
    .map((part) => (part.type === 'fraction' ? fraction.padEnd(2, '0') : part.value))
    .join('')
}
