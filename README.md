# IRIS Frontend · Sistema Inteligente de Análisis de Incidentes Tecnológicos y Asistencia mediante IA

Interfaz web modular construida en **HTML5, CSS3 y JavaScript puro (ES2022+ Zero-Bloat)** bajo estética **Futurista HUD**, diseñada como cliente oficial del ecosistema **IRIS** (`Frontend → Express API REST → MySQL 8 / n8n / Qdrant / Gemini`).

> **Regla de Seguridad Perimetral (`RNF01`):** Este repositorio jamás almacena claves secretas ni invoca directamente a `n8n`, `Qdrant` ni proveedores de IA. Toda comunicación ocurre exclusivamente hacia la API REST de Express (`/api/v1`).

---

## Paleta Visual Oficial (Estilo Futurista HUD)

| Token CSS | Hexadecimal | Uso en la Interfaz |
|---|---|---|
| `--iris-c1` | `#06141B` | Fondo base profundo (*Abyss*), campos de entrada y bloques técnicos |
| `--iris-c2` | `#11212D` | Superficies elevadas (*Obsidian*), menú lateral interactivo, tarjetas y modales |
| `--iris-c3` | `#253745` | Paneles interactivos (*Slate Dark*), cabeceras de tabla y estados activos |
| `--iris-c4` | `#4A5C6A` | Bordes técnicos (*Steel*), rejillas de gráficos y divisores |
| `--iris-c5` | `#9BA8AB` | Texto secundario (*Mist*), etiquetas de formulario, ejes y metadatos |
| `--iris-c6` | `#CCD0CF` | Texto primario de alto contraste (*Ice*), KPIs numéricos y trazos principales |

---

## Módulos Implementados (`INC-12` · `INC-20` · `INC-24`)

1. **Navegación Interactiva y Arquitectura Base (`INC-12`):**
   - Menú lateral interactivo desplegable: colapsable a riel de iconos en escritorio (`>= 1024px`) y cajón deslizable accesible con *backdrop* en tablet/móvil (`< 1024px`).
   - Enrutador SPA por hash (`#/dashboard`, `#/incidentes`, `#/conocimiento`, `#/asistente`) con soporte de parámetros de consulta.
   - Telemetría de conexión en vivo contra `GET /api/v1/health` y modal interactivo para configurar o probar la dirección de la API.
   - Cliente HTTP centralizado (`js/api.js`) con clase `ApiError`, control de *timeouts*, manejo de `429 Retry-After` y mapeo automático de errores de validación por campo (`aria-invalid="true"`).

2. **Gestión de Incidentes y Base de Conocimiento (`INC-20` · `RF01` · `RF02`):**
   - **Incidentes:** Listado con filtros reactivos (`categoriaId`, `prioridadId`, `estadoId`, `desde`, `hasta` + búsqueda instantánea), creación validada (`POST /api/v1/incidentes`), ficha detallada y transición entre los 4 estados (`PATCH /api/v1/incidentes/:id/estado`).
   - **Base de Conocimiento:** Listado con filtros por categoría, vigencia (`activo`) y verificación (`verificado`), creación y edición (`POST` / `PUT /api/v1/articulos`), y conmutadores rápidos de activación/verificación (`PATCH /api/v1/articulos/:id/estado`) destacando las fuentes válidas para RAG (`activo && verificado`).

3. **Dashboard Analítico con Gráficos JS Puros (`INC-24` · `RF07`):**
   - **4 Tarjetas KPI:** Total de incidentes del periodo, tasa de resolución (`%`), tiempo promedio de resolución (`h`) y categoría más recurrente.
   - **4 Gráficos Interactivos en JavaScript + SVG (`js/charts.js`):**
     1. Barras horizontales de incidentes por categoría (frecuencia y `%`, clic para filtrar).
     2. Línea y área luminosa de tendencia temporal (conmutador semanal ISO / diaria, *crosshair* y *tooltips* accesibles).
     3. Anillo radial + barras de distribución por prioridad (clic en segmento para filtrar).
     4. Columnas de tiempo promedio de resolución en horas por categoría con línea de media global.
   - **Verificabilidad SQL (`RNF06`):** Cero cifras inventadas o estimadas por IA; consume los 7 endpoints `/api/v1/analitica/*` y dispone de respaldo determinista sobre las filas SQL reales de `GET /api/v1/incidentes`.

4. **Asistente Inteligente RAG e Historial (`RF04` · `RF05` · `RF08`):**
   - Selección de incidente, bloqueo de envío ante descripción vacía (`RNF02`), visualización diferenciada de respuestas fundamentadas, fuentes con porcentaje de similitud, casos `Sin resultados` (`HU07`), historial por incidente y calificación de `1` a `5` estrellas.

---

## Estructura del Repositorio

```text
iris-frontend/
├── index.html                    # Shell SPA accesible con menú lateral desplegable
├── server.mjs                    # Servidor HTTP estático nativo Node.js (puerto 5500 por defecto)
├── package.json                  # Scripts start, dev y test (ES Modules, cero dependencias externas)
├── .env.example                  # Plantilla de variables públicas de puerto y URL base de la API
├── AI_USAGE.md                   # Registro transparente de herramientas de IA y verificación (HU12)
├── css/
│   └── styles.css                # Sistema visual futurista HUD responsive (390px / 834px / 1512px)
├── js/
│   ├── config.js                 # URL base de la API, paleta y persistencia local de preferencias
│   ├── api.js                    # Cliente HTTP modular hacia Express (/api/v1) y manejo de errores
│   ├── ui.js                     # Helpers DOM seguros contra XSS, alertas, tablas, skeletons y modales
│   ├── charts.js                 # 4 gráficos interactivos en JavaScript puro + SVG
│   ├── analytics-engine.js       # Orquestación y cálculo verificable de los 7 indicadores SQL
│   ├── seed-fallback.js          # Semilla determinista (20260831) para Modo Simulación Local explícito
│   ├── app.js                    # Enrutador SPA, control del menú lateral y telemetría /health
│   └── views/
│       ├── dashboard.view.js     # Vista Dashboard analítico (INC-24)
│       ├── incidentes.view.js    # Vista Gestión de incidentes (INC-20)
│       ├── conocimiento.view.js  # Vista Base de conocimiento (INC-20)
│       └── asistente.view.js     # Vista Asistente RAG, historial y calificación
└── tests/
    ├── frontend-unit.test.js         # Pruebas unitarias de config, semilla, analítica, gráficos y servidor
    ├── frontend-integration.test.js  # Pruebas de integración contra el contrato OpenAPI 3.1 del backend
    └── frontend-dom-views.test.js    # Montaje funcional de las 4 vistas y gráficos SVG
```

---

## Requisitos e Instalación Local (Sin Docker · `HU11`)

- **Node.js** `v20.0.0` o superior.
- **Repositorio Backend asociado:** [`lestergarcia711/iris-backend`](https://github.com/lestergarcia711/iris-backend) ejecutándose por defecto en `http://localhost:3000` (el origen `http://localhost:5500` ya está autorizado en `CORS_ORIGINS` del backend).

### Pasos de ejecución

```bash
# 1. Clonar el repositorio
git clone https://github.com/lucaspajarito01/iris-frontend.git
cd iris-frontend

# 2. (Opcional) Copiar variables de entorno locales
cp .env.example .env

# 3. Iniciar el servidor estático en http://localhost:5500
npm start

# 4. Ejecutar la suite completa de pruebas automatizadas
npm test
```

> También puedes abrir el botón **«Dirección API»** en la esquina inferior izquierda del menú lateral para cambiar y probar en caliente la URL del servidor Express (`GET /api/v1/health`) o activar el **Modo Simulación Local** (con los 150 incidentes y 28 artículos de la semilla determinista `20260831`) cuando evalúes la interfaz sin MySQL activo.

---

## Flujo de Ramas y Convenciones Git

- `main`: Rama estable de producción (protegida).
- `develop`: Rama de integración del equipo (protegida).
- `feature/INC-12-estructura-frontend`: Estructura modular, navegación responsive, vistas base y cliente API.
- `feature/INC-20-incidentes-conocimiento`: Módulos de incidentes, base de conocimiento y asistente conectados a Express.
- `feature/INC-24-dashboard-analitico`: Dashboard interactivo con gráficos JS, filtros reactivos, pruebas y documentación.
