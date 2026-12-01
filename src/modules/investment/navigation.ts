export const investmentCatalogPermissions = ['investment.catalogs.view', 'investment.sources.view']

export const investmentCatalogPages = [
  { catalog: 'institutions', slug: 'instituciones', title: 'Instituciones' },
  { catalog: 'sectors', slug: 'sectores', title: 'Sectores' },
  { catalog: 'strategic_axes', slug: 'ejes-estrategicos', title: 'Ejes estratégicos' },
  { catalog: 'intervention_types', slug: 'tipos-de-intervencion', title: 'Tipos de intervención' },
  { catalog: 'project_statuses', slug: 'estados', title: 'Estados de proyectos' },
] as const

export type InvestmentCatalogTab = (typeof investmentCatalogPages)[number]['catalog'] | 'sources'
