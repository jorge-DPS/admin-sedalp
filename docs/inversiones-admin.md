# Continuidad del módulo administrativo de inversiones

## Referencias verificadas

| Componente | Rama inicial | Commit de referencia |
| --- | --- | --- |
| Administrador | `feat/admin-inversiones` | `ae1f42b7b95dd4c149ad2507456385d9dd24c7d9` |
| Laravel | `feat/cierre-modulo-inversiones` | `47d13a1fb65cac7f9a41bc7204a8c998b5fdd984` |
| Portal | `chore/agentes-skills` | `2f1babc` |

Los tres árboles Git estaban limpios al iniciar. El verificador de tipos y la compilación inicial del administrador pasaron. Artisan enumeró 20 rutas administrativas de inversión. Boost confirmó Laravel 13.23.0, PHP 8.5 y PostgreSQL. La base configurada del cliente Axios ya termina en `/api`.

Se consultó la estructura del Excel local `BD Estrategica Proyectos GADLP ABC 2027.xlsx` en `archivos para la implementacion`. El archivo tiene hojas de proyectos, panel y listas. Las columnas separan provincia principal, cobertura múltiple, costo total, presupuesto de gestión y fuente. Laravel generaliza las dos hojas institucionales mediante su catálogo de instituciones y convierte el año fijo de la hoja en presupuestos por gestión. El contrato administrativo usa BOB, admite presupuestos sin importe y conserva una fuente documental distinta del financiamiento. El Excel se usó para identificar campos y relaciones. No se importaron sus registros.

No se localizaron `SIMRED_Continuidad_admin-sedalp.md` ni las variantes WebP o JPG de `SIMRED_Diagrama_ER_Proyectos` en los directorios del proyecto. Para las relaciones se consultaron código, migraciones, pruebas y decisiones recuperadas de MemPalace. Quedan postergados el tipo de cambio histórico y la coherencia provincial automática. La cobertura permanece explícita y sus distribuciones superpuestas no se suman en el administrador.

## Matriz REST

Las rutas usan el prefijo `/api/admin/investment`. El cliente agrega `/admin/investment` a la URL base existente. Los listados devuelven `data`, `links` y `meta`. Los recursos individuales devuelven `{ data }`.

| Método y ruta | Permiso | Parámetros, cuerpo y respuesta | Superficie |
| --- | --- | --- | --- |
| GET `/catalogs` | `investment.catalogs.view` | Mapa de opciones activas por catálogo. | Filtros y formularios |
| GET `/catalogs/{catalog}` | `investment.catalogs.view` | Página de 50 registros activos e inactivos. | Catálogos e instituciones |
| GET `/catalogs/{catalog}/{entry}` | `investment.catalogs.view` | Recurso individual o 404. | Disponible en Laravel. La edición usa el registro del listado. |
| POST `/catalogs/{catalog}` | `investment.catalogs.create` | Nombre y activo. Código requerido para instituciones y estados. Semáforo de estado `green`, `amber` o `red`. Recurso creado. | Catálogos e instituciones |
| PATCH `/catalogs/{catalog}/{entry}` | `investment.catalogs.update` | Campos admitidos por catálogo. Permite activar y desactivar. Conflictos de unicidad devuelven 409. | Catálogos e instituciones |
| GET `/sources` | `investment.sources.view` | `institution_id`, `fiscal_year`, `search`, `page`, `per_page`, `sort_by`, `sort_direction`. | Fuentes y selectores documentales |
| GET `/sources/{source}` | `investment.sources.view` | Fuente con institución o 404. | Fuentes |
| POST `/sources` | `investment.sources.create` | Institución activa, tipo y título requeridos. Proveedor, gestión, referencia, versión, URL HTTP(S), fecha y notas opcionales. `file` y `file_path` están prohibidos. | Fuentes |
| PATCH `/sources/{source}` | `investment.sources.update` | Actualización parcial. Laravel admite conservar la institución histórica de la fuente. | Fuentes |
| GET `/projects` | `investment.projects.view` | Institución, sector, eje, tipo, estado, provincia, municipio, región, fecha regional, `source_year`, búsqueda, orden y paginación. Una fecha regional requiere región. | Listado |
| GET `/projects/{project}` | `investment.projects.view` | Proyecto con relaciones de catálogo, territorio y fuente documental o 404. | Detalle y edición |
| POST `/projects` | `investment.projects.create` | Institución activa y nombre requeridos. Clasificación, cobertura, costo BOB, financiamiento y referencia documental opcionales. | Formulario |
| PATCH `/projects/{project}` | `investment.projects.update` | Los campos omitidos permanecen en el proyecto. Las listas territoriales enviadas reemplazan la asociación y aceptan IDs únicos activos. | Formulario |
| DELETE `/projects/{project}` | `investment.projects.delete` | Eliminación lógica, HTTP 204. | Detalle |
| PUT `/projects/{project}/publication` | `investment.projects.publish` | `{ is_published: boolean }`. Proyecto actualizado. | Detalle |
| GET `/projects/{project}/budgets` | `investment.budgets.view` | Paginado por gestión descendente. | Presupuestos |
| GET `/projects/{project}/budgets/{budget}` | `investment.budgets.view` | Presupuesto de ese proyecto. Un ID de otro proyecto devuelve 404. | Presupuestos |
| POST `/projects/{project}/budgets` | `investment.budgets.create` | Gestión única de 1900 a 2100, disponibilidad e importe presente. Admite fuente vinculada, referencia, financiamiento, fecha de verificación y notas. | Presupuestos |
| GET `/projects/{project}/budgets/{budget}/revisions` | `investment.budgets.view` | Historial paginado por número de revisión con importe, disponibilidad y fuentes anteriores y nuevos. | Historial |
| POST `/projects/{project}/budgets/{budget}/revisions` | `investment.budgets.revise` | Importe y disponibilidad. Admite fuente, referencia, financiamiento, fecha efectiva y motivo. Devuelve el presupuesto actualizado. | Historial |

Las claves de catálogo son `institutions`, `sectors`, `strategic_axes`, `intervention_types` y `project_statuses`. En proyectos, `budgets`, `is_published` y `published_at` quedan fuera del formulario general. Los presupuestos con estado `reported` requieren un importe, que puede ser cero. Los presupuestos `not_available` requieren `amount_bob: null`. Un registro ausente se representa por separado. La API admite hasta 16 enteros y dos decimales, que el administrador conserva como cadena.

La aplicación usa los permisos en el router y en los controles. Los selectores de provincia, municipio y región consultan la API territorial existente según los permisos respectivos. Laravel aplica autorización y validación en cada operación. El cliente conserva el manejo existente de HTTP 401 y muestra fallos de autorización, recursos inexistentes, conflictos y mensajes de validación cuando corresponden.

## Herramientas

| Herramienta | Procedencia y alcance | Uso |
| --- | --- | --- |
| Vue Best Practices y Vue Pinia Best Practices | `vuejs-ai/skills`, `198f0cd`, proyecto. La guía local de Vue complementa la disponible globalmente. | Composition API y estado acotado a cada flujo |
| Web Design Guidelines | `vercel-labs/agent-skills`, `1a2c79d`, proyecto. | Semántica de controles, foco, estados y diseño adaptable |
| Frontend Design | `anthropics/skills`, `e4bb5d9`, proyecto, instalada para Codex. | Jerarquía de información dentro del diseño institucional |
| Tailwind CSS Development | `backend-sedalp/.agents/skills`, guía local de Laravel. | Utilidades de Tailwind 4 y convenciones existentes |
| Ponytail y Ponytail Review | Plugin global 5.3.3. | Reuso, límites de componentes y revisión del cambio |
| Find Skills | `vercel-labs/skills`, guía global y CLI. | Inventario, búsqueda, instalación y validación de alcance |
| Council | Guía global local y agentes nativos de Codex. | Contrastar arquitectura, UX, permisos, cobertura y precisión |
| Playwright CLI | Skill `microsoft/playwright-cli`, `c872a33`, proyecto. CLI 0.1.25. | Verificación visual y funcional de la SPA en Edge |
| Spreadsheets | Runtime local de Codex `26.1123.11515`. | Lectura de estructura y encabezados del Excel |
| Laravel Boost | MCP local, Boost 2.4.13. | Información de aplicación y documentación de Laravel 13 |
| MemPalace | MCP local 3.12.0, wing `simred`. | Recuperación y continuidad por etapas |

Documentación consultada de [Metronic para Vue](https://keenthemes.com/metronic/tailwind/docs/getting-started/integration/vue), [KTUI](https://ktui.io/), [Laravel Boost](https://laravel.com/framework/docs/boost), [subagentes de Codex](https://learn.chatgpt.com/docs/agent-configuration/subagents), [Skills CLI](https://github.com/vercel-labs/skills) y [Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines).

## Alcance integrado

- Inversiones tiene un menú plegable propio, rutas de carga diferida y breadcrumbs. Los catálogos comparten una vista parametrizada. Proyectos, edición, detalle y fuentes tienen vistas propias.
- El cliente Axios, el almacén de autenticación Pinia, los tipos de respuesta Laravel, `AccessPageHeader`, `TerritoryPagination`, los selectores territoriales y el diálogo accesible ya existente se reutilizan. Los borradores de formularios permanecen en su vista. El listado de proyectos guarda filtros y página en la URL.
- Las escrituras de edición envían un PATCH diferencial. Las relaciones territoriales se actualizan mediante identificadores únicos y quedan omitidas cuando no cambian. El formulario conserva las asociaciones históricas y muestra las inconsistencias de provincias para revisión.
- El selector documental de proyectos y presupuestos se acota a la institución. La API sigue siendo responsable de rechazar vínculos inválidos. La fuente de financiamiento es un campo independiente.
- Las revisiones presupuestarias actualizan el importe vigente por el endpoint de Laravel y se vuelven a consultar en el historial. El presupuesto informado en cero, el N/D y la ausencia de registros tienen representaciones diferentes.
- Los archivos funcionales nuevos están en `src/modules/investment/` y en `src/layouts/components/sidebar/InvestmentNavigation.vue`. La integración ajustó `src/router/index.ts`, `src/types/router.d.ts` y `src/layouts/components/sidebar/AppSidebar.vue`. El instalador registró Frontend Design en `skills-lock.json` y añadió su guía y licencia en `.agents/skills/frontend-design/`. Este documento conserva la matriz y el estado de continuidad.

Los filtros de proyectos corresponden a `institution_id`, `sector_id`, `strategic_axis_id`, `intervention_type_id`, `project_status_id`, `province_id`, `municipality_id`, `region_id`, `region_date`, `source_year`, `search`, `page`, `per_page`, `sort_by` y `sort_direction`. El formulario general admite institución, nombre, unidad ejecutora y códigos de origen, campos de clasificación y sus descripciones, provincia principal, listas de provincia y municipio, alcance, costo, financiamiento, fuente documental y referencia/año. La validación detallada vive en los FormRequests de Laravel. Los campos de presupuesto y publicación tienen operaciones independientes.

## Pruebas y evidencia

| Prueba | Resultado |
| --- | --- |
| `npm run type-check` | Aprobada en la línea base y con todo el módulo. |
| `npm run build` | Aprobada en la línea base y con todo el módulo. |
| `git diff --check` | Aprobada. Git informó normalización CRLF de archivos de texto. |
| Pruebas existentes de inversión de Laravel en PostgreSQL aislado | 184 aprobadas y 1179 aserciones. El arnés asigna un esquema temporal y lo elimina al finalizar. |
| Precisión BOB | Aprobada con 16 enteros, dos decimales, cero, nulo y entradas fuera de contrato. |
| Playwright y Edge, con API interceptada | Aprobados el inicio de sesión, el menú, búsqueda, paginación, filtros y cobertura de tres municipios, alta y edición de proyectos, publicación, despublicación, eliminación, alta y desactivación de un catálogo, alta, detalle y edición de fuentes, presupuesto duplicado, alta con N/D, revisión con importe anterior cero, 403, recuperación de red y resultados vacíos. |
| Prueba adaptable | 1920 × 1080, 1366 × 768, 768 × 1024 y 390 × 844. Se comprobó ausencia de desbordamiento horizontal de página a 768 y 390 y se inspeccionaron capturas del listado y presupuestos. |

Las capturas de Playwright están en la carpeta temporal `simred-inversion-qa-20261127`. Incluyen listado de escritorio y móvil, formulario, ficha de proyecto, semáforo, fuentes, presupuestos y revisiones. Las cuentas y registros usados allí son ficticios. El entorno Laravel que se verificó es el arnés Pest con esquema de vida corta. Queda pendiente la prueba del navegador contra una instancia HTTP de Laravel autorizada con cuentas de prueba.

## Revisión de cierre

Se contrastaron el estado local frente a un almacén global, formularios seccionados frente a pasos y precisión decimal frente a conversiones a números. Se retuvieron estado local más URL, secciones visibles y decimal canónico. La autorización por operación permanece en Laravel y las pantallas aplican los permisos desde el almacén actual. La cobertura mantiene proyectos únicos y conserva las asociaciones explícitas.

Ponytail Review revisó las rutas, contratos, permisos y flujos de edición conectados. Se corrigió el indicador `amber` del estado, se conservaron valores históricos al preparar ediciones parciales y se mejoró el contraste de vínculos de tabla. Se eliminó un método REST sin consumidores.

Ambos repositorios de referencia conservaron sus commits iniciales y árboles Git limpios. Los cambios del administrador siguen locales en `feat/admin-inversiones`. La próxima verificación operativa es repetir los flujos Playwright con una instancia HTTP de prueba y las cuentas institucionales ficticias correspondientes.

El perfil ficticio de solo lectura verificó la obligación de iniciar sesión, la ausencia de acciones de cambio y de consultas presupuestarias, y la redirección de cuatro rutas directas protegidas. La salida del formulario con cambios mostró la confirmación de descarte.

Codex inició los subagentes nativos `architecture`, `contracts`, `permissions`, `qa`, `budgets` y `review`. Los encargos se interrumpieron al cierre sin un informe independiente concluido. El agente principal retomó las implementaciones, ejecutó sus propias comprobaciones y aplicó la revisión local. El protocolo de Council se utilizó en modalidad local abreviada. No se atribuye un consenso a los subagentes. Se consultó el proyecto externo agent-council como referencia pública y se usó la capacidad nativa de Codex para la delegación local.

Los servidores efectivamente utilizados fueron Laravel Boost y MemPalace por MCP. Code Mode se usó para identificar sus herramientas y agrupar comprobaciones. Playwright se ejecutó mediante su CLI y Edge. Frontend Design fue la única instalación del encargo. Para KTUI se usaron la documentación oficial y las clases y componentes ya instalados.


## Fase 2 · Auditoría del 30 de noviembre de 2026

El administrador partió de `99739145e9ad0de446216d491a911aa67c8e3cec`, rama `feat/admin-inversiones`. Backend y portal partieron de `47d13a1` y `2f1babc`, con árboles Git limpios. La línea base pasó TypeScript, compilación y diff de Git. Se recuperó el contexto de inversiones en MemPalace. El Excel estratégico seguía disponible. El documento de continuidad original y el diagrama E-R siguieron sin localizarse en las carpetas del proyecto.

### Hallazgos y estado

| Observación | Clasificación | Estado y evidencia |
| --- | --- | --- |
| Cambiar la institución dejaba enviar una fuente elegida de otra institución | Error confirmado | Corregida y verificada. Antes, Playwright observó un POST 422 de Laravel. Ahora se conserva visible la fuente y se explica la incompatibilidad. Cambiar de institución, volver a la original, elegir desde otra página y buscar otra fuente se verificaron por HTTP real. La selección incompatible ya no genera escritura. |
| El guardado permitía editar controles y podía retener la vista después de un 401 | Error confirmado | Corregida y verificada. Los cuatro formularios bloquean sus controles con un fieldset y conservan el borrador tras rechazo. La prueba real con latencia verificó bloqueo, Escape y foco al campo inválido. Revocar una sesión ficticia y guardar devolvió 401 y llevó al login. |
| Editar cobertura con territorios históricos producía un PATCH inválido | Error confirmado | Corregida y verificada. Un PATCH de metadatos omitió la cobertura y conservó las relaciones. Agregar otra opción con el histórico presente bloqueó el envío. Retirar explícitamente la provincia o el municipio histórico permitió que Laravel recibiera solo la lista correspondiente. La provincia principal inactiva se puede conservar sin reenviarla. |
| Los filtros solo ofrecían catálogos activos | Error confirmado | Corregida y verificada. Proyectos y fuentes usan páginas del catálogo bajo demanda. La prueba eligió una institución inactiva en otra página y encontró su proyecto y su fuente. Los formularios siguen consultando las opciones activas y conservan el vínculo histórico actual. |
| Acoplamiento del diálogo de inversiones al módulo municipal | Mejora justificada | `FormDialog.vue` queda en UI compartida y conserva props, slots y `requestClose()`. Los cinco consumidores municipales cambiaron solo sus referencias. Si una recarga retira el botón que abrió el diálogo, el foco vuelve a la sección estable. |
| El mensaje del presupuesto atribuía una revisión a un envío comparando contadores | Riesgo potencial | Mitigado. El POST devuelve el presupuesto actualizado. El mensaje confirma los valores reflejados y remite al historial para ver las revisiones. Se verificaron no-op, dos revisiones sucesivas y el importe vigente. No se provocó una carrera entre dos sesiones. |
| Iconos rotos y rediseño de formularios basados en el número de líneas | Propuesta descartada | Se verificaron las 12 clases usadas en el CSS local de KeenIcons y su presencia visual. El cambio de iconografía se limita a marcar decorativo el icono de acción del encabezado. La extracción del diálogo y del filtro paginado tiene consumidores concretos. Se conservaron el layout, el sidebar y los tokens institucionales. |

El detalle individual de catálogo se consume para resolver el nombre de un filtro seleccionado que no está en la página visible. Volver a abrir o paginar una selección conserva su nombre y estado. El editor sin permisos para consultar fuentes ni catálogos guardó un campo de metadatos y mantuvo la referencia documental sin hacer solicitudes a esas listas. Laravel sigue validando todos los permisos, asociaciones y valores.

### Integración real y regresión

Playwright se conectó desde Vite en `127.0.0.1:4190` a Laravel 13 en `127.0.0.1:4191`. Se usó PostgreSQL 18 desechable en el puerto 4193, con PostGIS, btree_gist y pg_trgm. El arnés existente crea un esquema temporal propio. El arranque y los datos ficticios se prepararon fuera de los repositorios. Se evitó la base local compartida al detectar tablas en su esquema público. CORS se limitó al origen del Vite de pruebas. Las solicitudes, los estados HTTP y la persistencia observados correspondieron a Laravel y PostgreSQL reales.

En Edge se verificaron alta, edición, activación y desactivación de catálogos, alta y edición de fuentes, rechazo de URL FTP, navegación a referencia HTTPS segura, selección múltiple, consulta del mismo proyecto desde tres municipios, publicación, despublicación y eliminación lógica. Presupuestos mostró ausencia de registro, cero, N/D, gestión duplicada, revisión sin cambios y dos revisiones hasta obtener un importe vigente N/D. Se observaron 200, 201, 204, 401, 403, 404 y 422. El 409 por carrera de unicidad se revisó en el controlador. La colisión de escritura concurrente quedó pendiente de reproducir. No se probó el perfil específico con permiso de actualización sin lectura.

La auditoría visual incluyó 1920 × 1080, 1366 × 768, 1024 × 768, 768 × 1024 y 390 × 844. En móvil se abrió el filtro, se avanzó de página, se eligió una opción inactiva y se aplicó el filtro con teclado. Se comprobó el foco tras 422 y al actualizar una tabla. Las capturas reales antes y después y los scripts auxiliares se conservan en la carpeta temporal `simred-fase2-20261130-082831`. La captura final de presupuestos muestra la tabla, el detalle y el historial tras terminar la carga. No se ejecutó un lector de pantalla.

Regresiones persistentes en este repositorio:

- `node --test tests/investment/values.test.mjs` requiere Node con soporte para importar TypeScript y verifica precisión BOB y cobertura histórica.
- `node tests/investment/browser.mjs` ejecuta Edge con Playwright instalado. Definir `SIMRED_QA_APP`, `SIMRED_QA_API`, `SIMRED_QA_FIXTURE`, `SIMRED_QA_EMAIL`, `SIMRED_QA_PASSWORD` y `SIMRED_PLAYWRIGHT_PACKAGE`. Opcionalmente definir `SIMRED_QA_READ_ONLY_EMAIL` y `SIMRED_QA_EVIDENCE`. `SIMRED_PLAYWRIGHT_PACKAGE` apunta al `package.json` del CLI instalado. Se exige una instancia HTTP de pruebas autorizada en loopback y una fixture recién creada con los IDs sintéticos de dos instituciones activas, otra inactiva en página posterior, las fuentes de Alfa y Beta y el proyecto con cobertura histórica. La forma JSON contiene `project`, `institutions`, `sources`, `provinces` y `municipalities`. El lanzador temporal conserva la preparación de esa fixture.
- Se comprueban tanto las respuestas reales como el cuerpo del PATCH y las escrituras que el cliente bloquea. La edición válida recarga el proyecto y confirma persistencia.

### Revisión de agentes, herramientas y archivos

Siete perspectivas entregaron resultados. Vue y contratos evaluaron el desacoplamiento y la semántica de PATCH a partir de las pruebas del orquestador. Seguridad validó el razonamiento de permisos y distinguió el 409 pendiente. UI revisó las capturas y pidió medir foco, teclado y estado estable. Integridad detectó el riesgo del mensaje sobre revisiones. QA repitió en Edge el acceso de solo lectura. Ponytail Review contrastó los casos de PATCH territorial con las aserciones reales. Los tres encargos iniciales de contexto completo no entregaron a tiempo y se continuaron con agentes de contexto acotado. La revisión final de código y contratos se completó desde el repositorio local.

Council comparó las opciones de desvincular automáticamente, conservar y advertir, o bloquear de forma silenciosa. Se optó por conservar y solicitar una decisión explícita. Para catálogos se eligió la paginación bajo demanda. En cierre se incorporaron el destino de foco estable y el mensaje de presupuesto basado en el recurso real. Los bloqueos iniciales de orquestación limitaron la primera ronda. El intercambio concluido y el criterio pendiente de lector de pantalla quedaron registrados.

Se usaron Vue Best Practices, Vue Pinia Best Practices, Tailwind CSS Development, Frontend Design, Web Design Guidelines, Find Skills, Council, Ponytail, Ponytail Review y Playwright. Laravel Boost aportó metadatos y documentación. Se utilizaron MCP, Code Mode y MemPalace. Find Skills exploró revisión Vue, depuración, REST, seguridad frontend, accesibilidad, auditoría visual, regresión, rendimiento, iconografía y agentes. Se descartaron duplicados de revisión, accesibilidad y testing por cobertura de las herramientas instaladas. KeenIcons cubrió las necesidades evaluadas. El manifiesto y el lockfile de dependencias quedaron intactos. [Metronic](https://keenthemes.com/metronic/tailwind/docs/) · [KTUI](https://ktui.io/) · [Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines) · [Lucide Vue](https://lucide.dev/guide/vue)

Se añadieron `FormDialog.vue`, `InvestmentCatalogFilter.vue`, `utils/territoryHistory.ts` y dos pruebas. Se actualizaron el cliente de catálogos, los formularios y vistas de inversiones, el tipo de proyecto, el encabezado compartido, las referencias municipales y este documento. La implementación anterior del diálogo se trasladó a UI. Laravel y Nuxt conservaron sus commits y árboles Git limpios. Los ajustes del administrador quedaron en su rama de trabajo.


La verificación final pasó `npm run type-check`, `npm run build`, `git diff --check` y las tres pruebas de valores. Se repitió `tests/investment/browser.mjs` sobre un esquema nuevo. Pest ejecutó las **184 pruebas de inversiones y 1.179 aserciones** en el clúster desechable. El preflight CORS respondió 204 con el origen de Vite. La regresión real de POA municipal abrió el diálogo compartido, enfocó su título, conservó un borrador al elegir «Seguir editando» después de Escape y registró el POA con HTTP 201. Edge también mostró el reintento tras desconexión y recuperó el listado con HTTP 200. Los otros consumidores municipales se verificaron por la interfaz compartida y TypeScript.


MemPalace permitió recuperar el contexto. El primer intento de escritura quedó bloqueado por la política de aprobación. El reintento autorizado guardó dos registros y la entrada de diario de esta fase. Se cerraron los servicios temporales de pruebas y se conservaron las capturas.
