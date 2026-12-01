import { createRouter, createWebHistory, type LocationQuery } from 'vue-router'

import DefaultLayout from '@/layouts/DefaultLayout.vue'
import {
  investmentCatalogPages,
  investmentCatalogPermissions,
} from '@/modules/investment/navigation'
import {
  canImportBoundaries,
  canViewBoundaries,
  canViewTerritorialMap,
} from '@/modules/maps/permissions'

import pinia from '@/stores'
import { useAuthStore } from '@/stores/auth'
import { reinitializeMetronic } from '@/utils/metronic'

function permissionAccess(allowed: (has: (permission: string) => boolean) => boolean) {
  const auth = useAuthStore(pinia)
  return allowed(auth.hasPermission) || { name: 'dashboard', query: { forbidden: '1' } }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),

  routes: [
    // Rutas públicas
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/auth/LoginView.vue'),
      meta: {
        title: 'Iniciar sesión',
        guestOnly: true,
      },
    },
    // Rutas protegidas
    {
      path: '/',
      component: DefaultLayout,

      meta: {
        requiresAuth: true,
      },

      children: [
        {
          path: 'municipal/poas',
          name: 'municipal.poas.index',
          redirect: (to) => {
            const { municipality, ...query } = to.query
            return typeof municipality === 'string' && /^[1-9]\d*$/.test(municipality)
              ? {
                  name: 'territory.poas.index',
                  params: { municipalityId: municipality },
                  query,
                  hash: to.hash,
                }
              : { name: 'territory.municipalities.index', query, hash: to.hash }
          },
        },
        {
          path: 'municipal/municipios/:municipalityId(\\d+)/poas/:poaId(\\d+)',
          name: 'municipal.poas.show',
          redirect: (to) => ({
            name: 'territory.poas.show',
            params: to.params,
            query: to.query,
            hash: to.hash,
          }),
        },
        {
          path: 'territorio/municipios',
          name: 'territory.municipalities.index',
          component: () => import('@/modules/territory/views/TerritoryManagementView.vue'),
          meta: {
            title: 'Municipios',
            breadcrumbs: ['Territorio', 'Municipios'],
            permission: 'municipalities.view',
          },
        },
        {
          path: 'territorio/municipios/:municipalityId(\\d+)',
          component: () => import('@/modules/territory/layouts/MunicipalityWorkspaceLayout.vue'),
          children: [
            {
              path: '',
              name: 'territory.municipalities.overview',
              component: () => import('@/modules/territory/components/MunicipalitySummary.vue'),
              meta: { title: 'Resumen municipal', permission: 'municipalities.view' },
            },
            {
              path: 'poas',
              name: 'territory.poas.index',
              component: () => import('@/modules/municipal/views/MunicipalPoasView.vue'),
              meta: { title: 'POA municipales', permission: 'municipal.poas.view' },
            },
            {
              path: 'poas/:poaId(\\d+)',
              name: 'territory.poas.show',
              component: () => import('@/modules/municipal/views/MunicipalPoaDetailView.vue'),
              meta: { title: 'Detalle del POA', permission: 'municipal.poas.view' },
            },
            {
              path: 'autoridades',
              name: 'territory.authorities',
              component: () =>
                import('@/modules/municipal/components/authorities/MunicipalAuthoritiesWorkspace.vue'),
              meta: { title: 'Autoridades', permission: 'municipal.authorities.view' },
            },
          ],
        },
        {
          path: 'mapas/capas',
          name: 'maps.layers',
          component: () => import('@/modules/maps/views/MapLayersView.vue'),
          meta: {
            title: 'Capas temáticas',
            breadcrumbs: ['Cartografía', 'Capas temáticas'],
            permission: 'maps.view',
          },
        },
        {
          path: 'mapas/delimitaciones',
          name: 'maps.boundaries',
          component: () => import('@/modules/maps/views/TerritorialBoundariesView.vue'),
          beforeEnter: () => permissionAccess(canViewBoundaries),
          meta: {
            title: 'Delimitaciones',
            breadcrumbs: ['Cartografía', 'Delimitaciones'],
          },
        },
        {
          path: 'mapas/delimitaciones/importar',
          name: 'maps.boundaries.import',
          component: () => import('@/modules/maps/views/BoundaryImportView.vue'),
          beforeEnter: () => permissionAccess(canImportBoundaries),
          meta: {
            title: 'Importar delimitaciones',
            breadcrumbs: ['Cartografía', 'Delimitaciones', 'Importar'],
          },
        },
        {
          path: 'mapas',
          name: 'maps.index',
          component: () => import('@/modules/maps/views/MapManagementView.vue'),
          beforeEnter: () => permissionAccess(canViewTerritorialMap),
          meta: {
            title: 'Visor territorial',
            breadcrumbs: ['Cartografía', 'Visor territorial'],
          },
        },
        {
          path: 'inversiones/panel-estrategico',
          name: 'investment.panel',
          component: () => import('@/modules/investment/views/InvestmentStrategicPanelView.vue'),
          meta: {
            permission: 'investment.projects.view',
            title: 'Panel Estratégico',
            breadcrumbs: ['Inversiones', 'Panel Estratégico'],
          },
        },
        {
          path: 'inversiones/proyectos',
          name: 'investment.projects.index',
          component: () => import('@/modules/investment/views/InvestmentProjectsView.vue'),
          meta: {
            title: 'Proyectos',
            breadcrumbs: ['Inversiones', 'Proyectos'],
            permission: 'investment.projects.view',
          },
        },
        {
          path: 'inversiones/proyectos/nuevo',
          name: 'investment.projects.create',
          component: () => import('@/modules/investment/views/InvestmentProjectFormView.vue'),
          meta: {
            title: 'Registrar proyecto',
            breadcrumbs: ['Inversiones', 'Proyectos', 'Registrar'],
            permission: 'investment.projects.create',
          },
        },
        {
          path: 'inversiones/proyectos/:projectId(\\d+)',
          name: 'investment.projects.show',
          component: () => import('@/modules/investment/views/InvestmentProjectDetailView.vue'),
          meta: {
            title: 'Detalle del proyecto',
            breadcrumbs: ['Inversiones', 'Proyectos', 'Detalle'],
            permission: 'investment.projects.view',
          },
        },
        {
          path: 'inversiones/proyectos/:projectId(\\d+)/editar',
          name: 'investment.projects.edit',
          component: () => import('@/modules/investment/views/InvestmentProjectFormView.vue'),
          meta: {
            title: 'Editar proyecto',
            breadcrumbs: ['Inversiones', 'Proyectos', 'Editar'],
            permission: ['investment.projects.view', 'investment.projects.update'],
          },
        },
        {
          path: 'inversiones/catalogos',
          name: 'investment.catalogs.index',
          component: () => import('@/modules/investment/views/InvestmentCatalogWorkspaceView.vue'),
          beforeEnter: (to) =>
            permissionAccess((hasPermission) => {
              if (to.query.tab === 'sources') return hasPermission('investment.sources.view')
              if (investmentCatalogPages.some(({ catalog }) => catalog === to.query.tab)) {
                return hasPermission('investment.catalogs.view')
              }
              return investmentCatalogPermissions.some(hasPermission)
            }),
          meta: {
            title: 'Catálogos de inversiones',
            breadcrumbs: ['Inversiones', 'Catálogos de inversiones'],
          },
        },
        {
          path: 'inversiones/fuentes',
          name: 'investment.sources.index',
          redirect: (to) => ({
            name: 'investment.catalogs.index',
            query: { ...to.query, tab: 'sources' },
            hash: to.hash,
          }),
        },
        ...investmentCatalogPages.map(({ catalog, slug }) => ({
          path: 'inversiones/' + slug,
          name: 'investment.catalogs.' + catalog,
          redirect: (to: { query: LocationQuery; hash: string }) => ({
            name: 'investment.catalogs.index',
            query: { ...to.query, tab: catalog },
            hash: to.hash,
          }),
        })),
        // Página inicial después del login
        {
          path: '',
          redirect: {
            name: 'dashboard',
          },
        },

        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/views/dashboard/DashboardView.vue'),
          meta: { title: 'Dashboard' },
        },
        {
          path: 'usuarios',
          name: 'users.index',
          component: () => import('@/modules/users/views/UserManagementView.vue'),
          meta: {
            title: 'Administrar usuarios',
            breadcrumbs: ['Administración', 'Usuarios'],
            permission: 'users.view',
          },
        },
        {
          path: 'roles',
          name: 'roles.index',
          component: () => import('@/modules/access/views/RoleManagementView.vue'),
          meta: {
            title: 'Roles y permisos',
            breadcrumbs: ['Administración', 'Roles'],
            permission: 'roles.view',
          },
        },
        {
          path: 'news',
          name: 'news.index',
          component: () => import('@/modules/news/views/NewsView.vue'),
          meta: {
            title: 'Noticias',
            breadcrumbs: ['Comunicación', 'Noticias'],
            permission: 'news.view',
          },
        },
        {
          path: 'account/integrations',
          name: 'account-integrations',
          component: () => import('@/views/account/IntegrationsView.vue'),
          meta: { title: 'Integraciones' },
        },
        {
          path: 'public-profile/profiles/default',
          name: 'public-profile-default',
          component: () => import('@/views/public-profile/PublicProfileDefaultView.vue'),
          meta: { title: 'Perfil público' },
        },
      ],
    },

    // Ruta inexistente
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],

  scrollBehavior() {
    return {
      top: 0,
    }
  },
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore(pinia)

  if (!authStore.sessionInitialized) {
    await authStore.initializeSession()
  }

  const requiresAuth = to.matched.some((record) => record.meta.requiresAuth)

  const guestOnly = to.matched.some((record) => record.meta.guestOnly)

  // No autenticado -> login
  if (requiresAuth && !authStore.isAuthenticated) {
    return {
      name: 'login',
    }
  }

  // Ya autenticado -> no permitir volver al login
  if (guestOnly && authStore.isAuthenticated) {
    return {
      name: 'dashboard',
    }
  }

  const requiredPermissions = [to.meta.permission ?? []].flat()

  if (
    requiresAuth &&
    requiredPermissions.some((permission) => !authStore.hasPermission(permission))
  ) {
    return {
      name: 'dashboard',
      query: {
        forbidden: '1',
      },
    }
  }

  return true
})

router.afterEach((to) => {
  document.title = `${to.meta.title ?? 'Inicio'} | SEDALP`

  reinitializeMetronic()
})

export default router
