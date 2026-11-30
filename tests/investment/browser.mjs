import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const {
  SIMRED_QA_APP,
  SIMRED_QA_API,
  SIMRED_QA_FIXTURE,
  SIMRED_QA_EMAIL,
  SIMRED_QA_PASSWORD,
  SIMRED_QA_READ_ONLY_EMAIL,
  SIMRED_QA_EVIDENCE,
  SIMRED_PLAYWRIGHT_PACKAGE,
} = process.env

assert(SIMRED_QA_FIXTURE && SIMRED_QA_EMAIL && SIMRED_QA_PASSWORD)
assert(SIMRED_PLAYWRIGHT_PACKAGE, 'Indica el package.json de la instalación local de Playwright CLI.')
const app = new URL(SIMRED_QA_APP)
const api = new URL(SIMRED_QA_API)
for (const url of [app, api]) {
  assert.equal(url.protocol, 'http:')
  assert.equal(url.hostname, '127.0.0.1', 'Las pruebas de escritura requieren una instancia aislada local.')
}
const start = new Date().toISOString()
const fixture = JSON.parse(await readFile(SIMRED_QA_FIXTURE, 'utf8'))
const { chromium } = createRequire(SIMRED_PLAYWRIGHT_PACKAGE)('playwright')
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
const page = await context.newPage()
const requests = []
const pageErrors = []
page.setDefaultTimeout(15000)
page.on('pageerror', (error) => pageErrors.push(error.message))
page.on('request', (request) => {
  const url = new URL(request.url())
  if (url.origin === api.origin) requests.push({ method: request.method(), path: url.pathname, query: url.search })
})

const locator = (name) => page.locator('[name="' + name + '"]')
const exactButton = (name) => page.getByRole('button', { name, exact: true })
const projectPath = '/api/admin/investment/projects'
const matches = (method, path) => (response) =>
  new URL(response.url()).origin === api.origin &&
  new URL(response.url()).pathname === path && response.request().method() === method
const writes = (method, path) => requests.filter((request) => request.method === method && request.path === path)
const fullName = 'QA proyecto consolidado ' + start

async function login(email) {
  await page.goto(new URL('/login', app).href)
  await page.getByLabel('Correo institucional').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(SIMRED_QA_PASSWORD)
  const response = page.waitForResponse(matches('POST', '/api/auth/login'))
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  assert.equal((await response).status(), 200)
  await page.waitForURL('**/dashboard')
}
async function capture(name) {
  if (!SIMRED_QA_EVIDENCE) return
  await mkdir(SIMRED_QA_EVIDENCE, { recursive: true })
  await page.screenshot({ path: join(SIMRED_QA_EVIDENCE, name + '.png') })
}
async function showEdit(id) {
  await page.goto(new URL('/inversiones/proyectos/' + id + '/editar', app).href)
  await locator('name').waitFor()
}
async function saveProject(button, method, path, status) {
  const response = page.waitForResponse(matches(method, path))
  await exactButton(button).click()
  const result = await response
  assert.equal(result.status(), status)
  return result
}

try {
  await login(SIMRED_QA_EMAIL)
  await page.goto(new URL('/inversiones/proyectos/nuevo', app).href)
  await locator('institution_id').selectOption(String(fixture.institutions[0]))
  await locator('name').fill(fullName)
  const sourcePages = page.getByRole('navigation', { name: 'Paginación de fuentes disponibles' })
  await sourcePages.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await locator('primary_investment_source_id').selectOption(String(fixture.sources[0]))
  await locator('institution_id').selectOption(String(fixture.institutions[1]))
  const conflict = page.getByText('La fuente pertenece a otra institución. Selecciona una fuente compatible o desvincúlala.', { exact: true })
  await conflict.waitFor()
  assert.equal(await locator('primary_investment_source_id').inputValue(), String(fixture.sources[0]))
  const before = writes('POST', projectPath).length
  await exactButton('Registrar proyecto').click()
  await page.getByRole('alert').getByText('Selecciona una fuente de la nueva institución o retira la anterior.').waitFor()
  assert.equal(writes('POST', projectPath).length, before)
  await capture('despues-fuente-incompatible')

  await locator('institution_id').selectOption(String(fixture.institutions[0]))
  await conflict.waitFor({ state: 'hidden' })
  await locator('institution_id').selectOption(String(fixture.institutions[1]))
  await conflict.waitFor()
  await page.getByLabel('Buscar fuente de la institución').fill('QA Informe Beta')
  await exactButton('Buscar fuentes').click()
  await locator('primary_investment_source_id').selectOption(String(fixture.sources[1]))
  await conflict.waitFor({ state: 'hidden' })
  await locator('total_cost_bob').fill('1234567890123456,78')
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 1400, downloadThroughput: -1, uploadThroughput: -1 })
  const createdResponse = page.waitForResponse(matches('POST', projectPath))
  await exactButton('Registrar proyecto').click()
  assert(await locator('name').isDisabled())
  assert(await locator('primary_investment_source_id').isDisabled())
  assert(await page.getByRole('button', { name: 'Guardando…', exact: true }).isDisabled())
  const created = await createdResponse
  assert.equal(created.status(), 201)
  assert.equal(writes('POST', projectPath).length, before + 1)
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
  const { data: createdProject } = await created.json()
  assert.equal(createdProject.primary_investment_source_id, fixture.sources[1])
  assert.equal(createdProject.total_cost_bob, '1234567890123456.78')
  await page.waitForURL('**/inversiones/proyectos/' + createdProject.id)
  const reads = page.waitForResponse(matches('GET', projectPath + '/' + createdProject.id))
  await page.reload()
  assert.equal((await reads).status(), 200)
  await page.getByRole('heading', { name: fullName, exact: true }).waitFor()

  await showEdit(fixture.project)
  await page.getByText('Puedes conservar la provincia principal histórica.', { exact: false }).waitFor()
  const fixturePath = projectPath + '/' + fixture.project
  await locator('short_name').fill('QA edición de metadatos')
  const kept = await saveProject('Guardar cambios', 'PATCH', fixturePath, 200)
  assert.deepEqual(kept.request().postDataJSON(), { short_name: 'QA edición de metadatos' })
  const { data: keptProject } = await kept.json()
  assert(keptProject.municipalities.some((item) => item.id === fixture.municipalities[0] && !item.active))
  assert(keptProject.provinces.some((item) => item.id === fixture.provinces[1] && !item.active))
  assert.equal(keptProject.main_province_id, fixture.provinces[1])
  await page.waitForURL('**/inversiones/proyectos/' + fixture.project)

  await showEdit(fixture.project)
  const activeMunicipality = page.getByRole('checkbox', { name: /QA Municipio vigente/ })
  await activeMunicipality.check()
  await page.getByText(/Para modificar los municipios beneficiados/).waitFor()
  const previousPatches = writes('PATCH', fixturePath).length
  await exactButton('Guardar cambios').click()
  assert.equal(writes('PATCH', fixturePath).length, previousPatches)
  assert(await page.getByRole('button', { name: /Quitar QA Municipio histórico/ }).isVisible())
  await capture('despues-cobertura-historica')
  await activeMunicipality.uncheck()
  await page.getByRole('checkbox', { name: 'QA Provincia vigente', exact: true }).check()
  await page.getByText(/Para modificar las provincias beneficiadas/).waitFor()
  await exactButton('Guardar cambios').click()
  assert.equal(writes('PATCH', fixturePath).length, previousPatches)
  await page.getByRole('button', { name: /Quitar QA Provincia histórica/ }).click()
  const changed = await saveProject('Guardar cambios', 'PATCH', fixturePath, 200)
  assert.deepEqual(changed.request().postDataJSON(), { province_ids: [fixture.provinces[0]] })
  await page.waitForURL('**/inversiones/proyectos/' + fixture.project)

  await page.goto(new URL('/inversiones/proyectos', app).href)
  const catalogsBefore = requests.filter((request) => request.path.includes('/catalogs')).length
  await page.getByText('Filtros avanzados', { exact: true }).click()
  assert.equal(requests.filter((request) => request.path.includes('/catalogs')).length, catalogsBefore)
  await page.locator('summary').filter({ hasText: /^Institución/ }).click()
  const institutionPages = page.getByRole('navigation', { name: 'Paginación de institución' })
  await institutionPages.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await locator('institution_id').selectOption(String(fixture.institutions[2]))
  await exactButton('Aplicar filtros').click()
  await page.getByRole('link', { name: 'QA Proyecto de institución inactiva', exact: true }).waitFor()
  assert.equal(new URL(page.url()).searchParams.get('institution_id'), String(fixture.institutions[2]))
  await capture('despues-filtro-inactivo')

  await showEdit(fixture.project)
  await locator('short_name').fill('QA borrador con sesión revocada')
  const token = await page.evaluate(() => localStorage.getItem('access_token'))
  assert(token)
  const logout = await page.request.post(new URL('/api/auth/logout', api).href, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
  })
  assert.equal(logout.status(), 200)
  await saveProject('Guardar cambios', 'PATCH', fixturePath, 401)
  await page.waitForURL('**/login')

  if (SIMRED_QA_READ_ONLY_EMAIL) {
    await login(SIMRED_QA_READ_ONLY_EMAIL)
    await page.goto(new URL('/inversiones/proyectos/' + fixture.project, app).href)
    await page.getByRole('heading', { name: 'Cobertura territorial', exact: true }).waitFor()
    assert.equal(await page.getByRole('heading', { name: 'Presupuestos por gestión' }).count(), 0)
    assert.equal(await exactButton('Publicar').count(), 0)
    await page.goto(new URL('/inversiones/proyectos/' + fixture.project + '/editar', app).href)
    await page.waitForURL('**/dashboard?forbidden=1')
  }
  assert.deepEqual(pageErrors, [])
  console.log('HTTP real: fuentes, bloqueo de guardado, persistencia decimal, cobertura, filtro histórico, 401 y permisos verificados.')
} finally {
  await browser.close()
}
