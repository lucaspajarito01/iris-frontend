# Registro de Uso Responsable de Inteligencia Artificial (`AI_USAGE.md`)

Documento de trazabilidad exigido por **RNF10 / HU12** y el **Anexo A** del Roadmap SCRUM para evidenciar las herramientas de IA empleadas como apoyo técnico, las decisiones tomadas por el equipo y las validaciones ejecutadas.

---

## 1. Herramientas de IA Utilizadas

| Herramienta | Modelo / Entorno | Integrante Responsable | Propósito General |
|---|---|---|---|
| Google Antigravity IDE | Asistente Agéntico de Ingeniería | Lucas Samuel Pajarito Surek (`Dev C` · Scrum Master) | Apoyo en maquetación CSS futurista responsive, estructuración modular ES2022 sin dependencias externas (*Zero-Bloat*), gráficos SVG interactivos y batería de pruebas con `node:test`. |

---

## 2. Participación y Componentes Asistidos

| Fecha | Tarea ClickUp | Componente / Archivo | Tipo de Apoyo de IA | Responsable |
|---|---|---|---|---|
| 29/11/2026 | `INC-12` | `server.mjs`, `js/config.js`, `js/api.js`, `js/ui.js`, `css/styles.css`, `index.html` | Estructuración del cliente HTTP con `ApiError`, menú lateral desplegable responsive y tokens CSS con la paleta de 6 colores definida. | Dev C (Lucas Pajarito) |
| 29/11/2026 | `INC-20` | `js/views/incidentes.view.js`, `js/views/conocimiento.view.js`, `js/views/asistente.view.js` | Conexión de formularios, tablas reactivas, modales accesibles y manejo de estados de carga/error contra el contrato OpenAPI 3.1 de `iris-backend`. | Dev C (Lucas Pajarito) |
| 29/11/2026 | `INC-24` | `js/analytics-engine.js`, `js/charts.js`, `js/views/dashboard.view.js`, `tests/*.test.js` | Construcción de 4 gráficos interactivos en JS puro + SVG, agregación verificable de los 7 indicadores SQL y pruebas automatizadas. | Dev C (Lucas Pajarito) |

---

## 3. Decisiones Técnicas Tomadas con Apoyo de IA

1. **Gráficos interactivos en JavaScript puro + SVG (`js/charts.js`) sin librerías CDN externas:**
   - *Alternativas consideradas:* Cargar `Chart.js` desde un CDN externo vs. construir generadores SVG interactivos propios en JavaScript puro.
   - *Por qué se adoptó:* Cumple el criterio explícito de ClickUp (`INC-24`: *gráficos interactivos en JavaScript puro*), elimina fallos si el entorno local del evaluador no tiene salida a Internet, garantiza control exacto sobre la paleta `#06141B`–`#CCD0CF` y ofrece accesibilidad nativa por teclado (`tabindex="0"`, `role="status"`, `aria-live="polite"`).
2. **Alineación estricta de puertos y direcciones (`:5500` → `:3000/api/v1`):**
   - *Decisión:* Configurar `server.mjs` por defecto en el puerto `5500` y `DEFAULT_API_BASE_URL` en `http://localhost:3000/api/v1`.
   - *Por qué se adoptó:* Tras inspeccionar `.env.example` y `docs/openapi.json` en `iris-backend`, `CORS_ORIGINS` autoriza explícitamente `http://localhost:5500,http://127.0.0.1:5500`, evitando bloqueos CORS en la integración del equipo.
3. **Doble vía verificable para el Dashboard Analítico (`RNF06`):**
   - *Decisión:* `fetchDashboardAnalytics` consulta primero los 7 endpoints `/api/v1/analitica/*`; si responden `404` mientras `INC-16` termina de integrarse en el backend, calcula exactamente las mismas fórmulas SQL (`TIMESTAMPDIFF(MINUTE, ...)` truncado y semanas ISO lunes `YEARWEEK(..., 1)`) sobre las filas reales devueltas por `GET /api/v1/incidentes`. En ningún escenario se estiman ni inventan cifras con IA.

---

## 4. Verificación Realizada

- **Contraste de contrato API:** Se verificaron contra `docs/openapi.json` y los validadores de `iris-backend` los nombres exactos en `camelCase` (`categoriaId`, `prioridadId`, `estadoId`, `usuarioId`, `desde`, `hasta`, `activo`, `verificado`, `puntuacion`, `comentario`) y la estructura de errores `{ ok: false, status, message, details: [{ campo, mensaje }] }`.
- **Paridad matemática con la semilla SQL (`SEMILLA_FIJA = 20260831`):** Se comprobó mediante `tests/frontend-unit.test.js` que sobre los 150 incidentes de la semilla se obtienen exactamente `105` resueltos/cerrados (`70.0%` de tasa de resolución), `25` fuentes activas y verificadas de `28` artículos, y las `12` semanas ISO con conteos `[10, 11, 12, 13, 12, 14, 13, 12, 13, 14, 13, 13]`.
- **Pruebas automatizadas (`npm test`):** Ejecución de 3 suites con `node:test` cubriendo pruebas unitarias, integración HTTP de extremo a extremo (incluyendo códigos `200`, `201`, `400`, `404` y `429`) y montaje funcional de vistas DOM y gráficos SVG.

---

## 5. Qué NO se Delegó a la IA

- La definición de requerimientos funcionales (`RF01`–`RF08`), reglas de negocio (prohibición de consumir n8n/Qdrant desde el navegador, exigencia de artículos activos y verificados, rechazo de descripciones vacías) y diseño de la paleta visual corporativa.
- El diseño del modelo relacional, la semilla determinista del equipo (`20260831`), la gobernanza de ramas SCRUM (`main`, `develop`, `feature/INC-*`) y la revisión cruzada mediante Pull Requests entre los tres desarrolladores.
