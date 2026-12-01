# Registro de Uso Responsable de Inteligencia Artificial (`AI_USAGE.md`)

Documento de trazabilidad exigido por **RNF10 / HU12** y el **Anexo A** del Roadmap SCRUM para evidenciar las herramientas de IA utilizadas como apoyo técnico, las decisiones de diseño e ingeniería adoptadas por el equipo y las validaciones realizadas sobre `iris-frontend`.

---

## 1. Herramientas de IA Utilizadas

| Herramienta | Modelo / Entorno | Integrante Responsable | Propósito General |
|---|---|---|---|
| Google Antigravity IDE | Asistente Agéntico de Ingeniería | Lucas Samuel Pajarito Surek (`Dev C` · Scrum Master) | Apoyo en arquitectura modular ES2022 sin dependencias externas (*Zero-Bloat*), evolución del modelo visual ejecutivo Liquid-Glass, gráficos SVG con curvas cúbicas suaves y suites de pruebas automatizadas con `node:test`. |

---

## 2. Participación y Componentes Asistidos

| Fecha | Tarea ClickUp | Componente / Archivo | Tipo de Apoyo de IA | Responsable |
|---|---|---|---|---|
| 29/11/2026 | `INC-12` | `server.mjs`, `js/config.js`, `js/api.js`, `js/ui.js`, `index.html` | Construcción del servidor estático, cliente HTTP con `ApiError`, enrutador SPA y navegación lateral responsive. | Dev C (Lucas Pajarito) |
| 29/11/2026 | `INC-20` | `js/views/incidentes.view.js`, `js/views/conocimiento.view.js` | Formularios validados, tablas interactivas, filtros combinados y conexión al contrato OpenAPI 3.1 de `iris-backend`. | Dev C (Lucas Pajarito) |
| 29/11/2026 – 01/12/2026 | `INC-24` | `css/styles.css`, `js/charts.js`, `js/analytics-engine.js`, `js/views/dashboard.view.js` | Modelo visual Liquid-Glass inspirado en los mockups de referencia, justificación de textos, aplicación estricta de los 6 colores oficiales y 4 gráficos SVG interactivos. | Dev C (Lucas Pajarito) |
| 01/12/2026 | `INC-26` · `INC-32` | `js/views/asistente.view.js`, `js/api.js`, `tests/*.test.js`, `README.md` | Pulido de experiencia orientada al cliente final sin exponer URLs ni rutas internas, respaldo local transparente, sincronización de guías y documentación final. | Dev C (Lucas Pajarito) |
| 01/12/2026 | Auth & Roles | `js/views/login.view.js`, `js/views/perfil.view.js`, `js/views/usuario.view.js`, `js/views/tecnico.view.js`, `js/views/admin-gestion.view.js`, `js/app.js` | Interfaz de login/registro con cookies `httpOnly`, control de acceso por rol, tema claro/oscuro sobre la paleta de 6 colores, paneles específicos de Usuario/Técnico/Admin y pruebas de cobertura. | Dev C (Lucas Pajarito) |

---

## 3. Decisiones Técnicas Tomadas con Apoyo de IA

1. **Modelo visual Liquid-Glass y experiencia 100% orientada al cliente final:**
   - *Problema detectado:* Mostrar indicadores técnicos como `API: localhost:3000/api/v1` o siglas internas restaba claridad ejecutiva para el usuario final.
   - *Decisión adoptada:* Reemplazar toda telemetría técnica visible por un indicador limpio de servicio (*Servicio en línea* / *Modo autónomo activo*), aplicar contenedores flotantes esmerilados con píldoras elevadas siguiendo las imágenes de referencia, justificar los párrafos descriptivos (`text-align: justify`) y verificar mediante pruebas automatizadas que ni `index.html` ni las vistas renderizadas expongan rutas o puertos internos.
2. **Gráficos ejecutivos en JavaScript puro + SVG con curvas suaves (`js/charts.js`):**
   - *Alternativas consideradas:* Dependencias externas por CDN vs. motor vectorial propio en JavaScript puro.
   - *Por qué se adoptó:* Garantiza funcionamiento 100% offline, respeta exactamente la paleta `#06141B`–`#CCD0CF`, incorpora interpolación cúbica suave (`buildSmoothCurvePath`), barras tipo cápsula y anillo segmentado con soporte de teclado (`tabindex="0"`, `role="status"`).
3. **Respaldo autónomo transparente y verificabilidad SQL (`RNF06`):**
   - *Decisión:* Si el servidor Express está encendido, `irisApi` consume en tiempo real `/api/v1/*` (incluyendo los 7 endpoints `/api/v1/analitica/*`); si el cliente abre la interfaz sin backend levantado (`NETWORK_ERROR`), conmuta de forma transparente al almacén determinista (`SEMILLA_FIJA = 20260831`) sin mostrar errores técnicos de red ni cifras inventadas.

---

## 4. Verificación Realizada

- **Paridad con la semilla determinista (`20260831`):** Comprobación exacta de `150` incidentes, `105` resueltos/cerrados (`70.0%`), `28` guías (`25` activas y verificadas) y la serie de `12` semanas ISO `[10, 11, 12, 13, 12, 14, 13, 12, 13, 14, 13, 13]`.
- **Auditoría automatizada de interfaz limpia:** Aserciones en `tests/frontend-dom-views.test.js` que verifican cero apariciones de `localhost:3000` o `/api/v1` en las vistas y presencia de justificación tipográfica (`.text-justify`).
- **Validación responsiva multi-dispositivo:** Revisión en anchos de escritorio (`1512px`), tablet (`834px`) y móvil (`390px`), comprobando proporciones del menú lateral, tarjetas Bento y legibilidad.

---

## 5. Qué NO se Delegó a la IA

- La definición de los requerimientos funcionales y no funcionales del proyecto, la selección de la paleta corporativa de 6 colores y el modelo estético de referencia entregado por el equipo.
- La gobernanza de ramas protegidas (`main`, `develop`), la partición de tareas en ClickUp y la validación humana de los criterios de aceptación antes de cada integración.
