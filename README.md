# SEDALP

Aplicación SPA construida con Vue 3, Vite y Metronic 9 Tailwind.

## Requisitos

- Node.js `^22.18.0` o `>=24.12.0`
- npm

## Comandos

```sh
npm install
npm run dev
npm run type-check
npm run build
npm run preview
```

## Cartografía administrativa

Configura `VITE_API_URL` con la URL base de una instancia Laravel autorizada, incluido el sufijo `/api`. Para cargar Shapefile, la instancia necesita PostgreSQL con PostGIS, PHP con ZipArchive y GDAL según el README del backend.

En Cartografía, abre **Visor territorial** para explorar geometrías, **Delimitaciones** para administrar versiones o **Capas temáticas** para administrar carreteras, ríos y límites regionales heredados. Desde **Delimitaciones → Importar** puedes cargar un archivo completo o individual, resolver correspondencias y guardar una versión para revisión. La publicación se confirma por separado en **Delimitaciones**.

Los detalles del flujo, los permisos y los contratos REST están en el [mapeo técnico](MAPEO_PROYECTO%20VUEJS3.md#cartografía-administrativa).

## Inversiones

**Panel Estratégico**, **Proyectos** y **Catálogos de inversiones** son las entradas principales. La pantalla de catálogos reúne instituciones, sectores, ejes estratégicos, tipos de intervención, estados y fuentes. Cada pestaña respeta los permisos de consulta y de edición. La ficha de proyecto permite registrar presupuestos y sus revisiones por gestión.

El Panel Estratégico abre en **Gestión administrativa** y permite consultar registros, incluidos los borradores. **Vista previa pública** muestra los datos y límites que Laravel ya expone al portal. La ficha administrativa ofrece, además, una vista previa de los campos públicos de un proyecto antes de publicarlo.

Consulta los [contratos y requerimientos pendientes](MAPEO_PROYECTO%20VUEJS3.md#inversiones-y-panel-estratégico).

## Estructura del proyecto

```text
src/
├── assets/
│   ├── metronic/        # Fuentes CSS/JS originales de Metronic
│   └── main.css         # Punto de entrada de estilos de la aplicación
├── components/
│   └── ui/              # Componentes visuales reutilizables
├── layouts/             # Layout global y sus componentes
├── mocks/               # Datos simulados para desarrollo
├── router/              # Rutas y metadatos de navegación
├── services/            # Cliente HTTP y servicios de la API
├── utils/               # Adaptadores e inicialización de librerías
└── views/               # Páginas asociadas directamente a rutas
    ├── access-control/
    │   ├── RoleManagementView.vue
    │   └── UserManagementView.vue
    ├── account/
    │   └── IntegrationsView.vue
    ├── auth/
    │   └── LoginView.vue
    ├── dashboard/
    │   └── DashboardView.vue
    ├── public-profile/
    │   └── PublicProfileDefaultView.vue

public/
├── css/                 # Bundles compilados de Metronic
├── js/                  # Scripts compilados de Metronic
├── media/               # Imágenes, iconos y logotipos
└── vendors/             # Dependencias estáticas del tema
```

### Convenciones

- Una vista que sea destino de Vue Router pertenece a `src/views`.
- Las vistas se agrupan por dominio cuando exista más de una sección funcional.
- Los componentes visuales compartidos pertenecen a `src/components/ui`.
- Los servicios y datos simulados no se guardan dentro de `views`; pertenecen a `src/services` y `src/mocks`.
- Los contenedores que definen la estructura visual global pertenecen a `src/layouts`.
- El código de Metronic se mantiene aislado en `src/assets/metronic`; no se mezcla con componentes de negocio.
- Los imports internos usan el alias `@`, que apunta a `src`.
- Las vistas del router se cargan de forma diferida para separar el bundle por página.

## Integración con Metronic

La integración sigue la guía oficial de Metronic para Vue:

1. Los fuentes de Metronic están en `src/assets/metronic`.
2. Los recursos multimedia y bundles estáticos están en `public`.
3. `src/assets/main.css` importa los estilos del tema y KeenIcons.
4. `src/main.js` aplica el tema antes de montar Vue y carga los scripts de Metronic.
5. `src/router/index.js` reinicializa las instancias visuales después de cada navegación.

Documentación oficial:

- [Integración de Metronic con Vue](https://keenthemes.com/metronic/tailwind/docs/getting-started/integration/vue)
- [Documentación de Metronic Tailwind](https://keenthemes.com/metronic/tailwind/docs/)

> Metronic es un producto con licencia. Conserva los archivos originales descargados y revisa la licencia correspondiente antes de desplegar el proyecto.
