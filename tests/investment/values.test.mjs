import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatMoney, normalizeMoney } from '../../src/modules/investment/utils/money.ts'
import { retainedInactiveTerritoryNames } from '../../src/modules/investment/utils/territoryHistory.ts'

test('transporta cero, N/D y números grandes con precisión decimal', () => {
  assert.equal(normalizeMoney(''), null)
  assert.equal(normalizeMoney('000,0'), '0.00')
  assert.equal(normalizeMoney('1234567890123456,78'), '1234567890123456.78')
  assert.equal(formatMoney(null), 'N/D')
  assert.match(formatMoney('0.00'), /0,00/)
  assert.match(formatMoney('1234567890123456.78'), /1\.234\.567\.890\.123\.456,78/)
  for (const input of ['NaN', '-0.01', '1e5', '0,001', '12345678901234567.00']) {
    assert.throws(() => normalizeMoney(input))
  }
})

const original = [
  { id: 1, name: 'Municipio histórico', active: false },
  { id: 2, name: 'Municipio vigente', active: true },
]

test('permite conservar una cobertura histórica idéntica, incluso si cambia su orden', () => {
  assert.deepEqual(retainedInactiveTerritoryNames(original, [2, 1]), [])
})

test('requiere resolver solo los territorios inactivos que se conservarían en la lista modificada', () => {
  assert.deepEqual(retainedInactiveTerritoryNames(original, [1, 2, 3]), ['Municipio histórico'])
  assert.deepEqual(retainedInactiveTerritoryNames(original, [2, 3]), [])
  assert.deepEqual(retainedInactiveTerritoryNames(undefined, [2]), [])
})
