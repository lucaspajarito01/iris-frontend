# IRIS Frontend · Plataforma Inteligente de Soporte y Analítica Operativa

Aplicación web modular construida en **HTML5, CSS3 y JavaScript puro (ES2022+ sin dependencias externas)** bajo el modelo visual **Ejecutivo Liquid-Glass**, diseñada como interfaz oficial orientada al cliente dentro del ecosistema **IRIS** (`Frontend → Express API REST → MySQL 8 / n8n / Qdrant / Gemini`).

> **Seguridad Perimetral y Experiencia Limpia (`RNF01`):** Este repositorio jamás almacena claves secretas, nunca invoca directamente a `n8n`, `Qdrant` ni proveedores de IA desde el navegador, y nunca expone rutas internas ni direcciones técnicas (`http://localhost:3000/api/v1`) en la interfaz visible del usuario.

---

## Modelo Visual Liquid-Glass y Paleta Corporativa Oficial

La interfaz emplea contenedores flotantes de cristal esmerilado (`backdrop-filter: blur(22px)`), botones de navegación en píldora elevada, justificación editorial de textos (`text-align: justify`) y los **6 colores oficiales** del proyecto:

| Variable CSS | Hexadecimal | Aplicación Visual |
|---|---|---|
| `--iris-c1` | `#06141B` | Fondo profundo base (*Abyss*), controles de entrada y pistas de gráficos |
| `--iris-c2` | `#11212D` | Contenedores flotantes esmerilados (*Obsidian*), menú lateral y ventanas modales |
| `--iris-c3` | `#253745` | Píldoras de menú (*Slate Dark*), tarjetas interiores y cabeceras de tabla |
| `--iris-c4` | `#4A5C6A` | Bordes esmerilados (*Steel*), divisores sutiles y rejillas de referencia |
| `--iris-c5` | `#9BA8AB` | Texto secundario (*Mist*), subtítulos, leyendas y metadatos |
| `--iris-c6` | `#CCD0CF` | Texto primario de alto contraste (*Ice*), cifras KPI y títulos principales |

---

## Módulos y Capacidades Implementadas (`INC-12` · `INC-20` · `INC-24` · `INC-26` · `INC-32`)

1. **Arquitectura Flotante, Menú Lateral Estilizado y Respaldo Transparente (`INC-12`):**
   - Menú lateral flotante colapsable a riel compacto de iconos en escritorio (`>= 1024px`) y cajón deslizable con cierre por tecla `Escape` o *backdrop* en pantallas medianas y móviles (`< 1024px`).
   - Enrutador SPA por hash (`#/dashboard`, `#/incidentes`, `#/conocimiento`, `#/asistente`), buscador rápido superior y tarjeta de estado operativo (*Servicio en línea* / *Modo autónomo activo*) libre de URLs técnicas.
   - Cliente HTTP centralizado (`js/api.js`) con clase `ApiError`, manejo de `429 Retry-After`, validación accesible (`aria-invalid="true"`) y conmutación automática transparente hacia la semilla verificable (`20260831`) cuando se evalúa sin servidor activo.

2. **Gestión de Incidentes y Base de Conocimiento (`INC-20` · `RF01` · `RF02`):**
   - **Incidentes:** Tarjetas resumen en tiempo real, filtros combinables por área, prioridad, estado, rango de fechas y texto libre, alta validada (`POST /api/v1/incidentes`), ficha completa con cálculo automático de horas empleadas y cambio de estado (`PATCH /api/v1/incidentes/:id/estado`).
   - **Base de Conocimiento:** Catálogo con filtros rápidos, creación y edición de guías (`POST` / `PUT /api/v1/articulos`), activación/verificación inmediata (`PATCH /api/v1/articulos/:id/estado`) y botón de sincronización con el buscador inteligente (`POST /api/v1/articulos/indexar`).

3. **Panel General con Gráficos Ejecutivos en JS + SVG (`INC-24` · `RF07` · `RNF06`):**
   - **4 Tarjetas KPI:** Total de incidentes, tasa de resolución con barra de progreso, tiempo promedio de atención en horas y categoría más recurrente.
   - **Grilla Bento con 4 Visualizaciones Interactivas (`js/charts.js`):**
     1. Curva cúbica suave con área degradada para la evolución semanal ISO o diaria de casos recibidos y solucionados.
     2. Barras horizontales tipo cápsula para incidencia por categoría (clic para filtrar).
     3. Anillo segmentado luminoso con leyenda ejecutiva lateral para distribución por prioridad (clic para filtrar).
     4. Columnas tipo cápsula vertical para tiempo promedio de atención por área tecnológica con línea de media global.
   - **Cero cifras inventadas (`RNF06`):** Todos los indicadores provienen de consultas SQL verificables (`/api/v1/analitica/*` o agregación exacta sobre `GET /api/v1/incidentes`).

4. **Asistente Inteligente, Historial y Valoración (`INC-26` · `RF04` · `RF05` · `RF08`):**
   - Orientación paso a paso fundamentada exclusivamente en guías activas y verificadas, bloqueo ante descripciones vacías (`RNF02`), aviso explícito cuando no existen coincidencias suficientes (`HU07`), historial completo de consultas por caso y calificación de `1` a `5` estrellas con comentario opcional.

---

## Estructura del Proyecto

```text
iris-frontend/
├── index.html                        # Interfaz principal Liquid-Glass libre de rutas expuestas
├── server.mjs                        # Servidor HTTP estático nativo Node.js (puerto 5500 por defecto)
├── package.json                      # Scripts start, dev y test (ES Modules, cero dependencias externas)
├── .env.example                      # Variables opcionales de puerto y conexión interna al backend
├── AI_USAGE.md                       # Registro transparente de herramientas de IA y verificación (HU12)
├── css/
│   └── styles.css                    # Sistema de diseño Liquid-Glass responsive (1512px / 834px / 390px)
├── js/
│   ├── config.js                     # Paleta oficial, preferencias locales y normalización interna de API
│   ├── api.js                        # Cliente HTTP modular con respaldo autónomo transparente
│   ├── ui.js                         # Componentes DOM seguros contra XSS, iconos SVG, tablas y modales
│   ├── charts.js                     # 4 gráficos ejecutivos en JavaScript puro + SVG (curvas suaves y cápsulas)
│   ├── analytics-engine.js           # Motor determinista de los 7 indicadores SQL del panel general
│   ├── seed-fallback.js              # Semilla reproducible (20260831: 150 incidentes y 28 guías)
│   ├── app.js                        # Enrutador SPA, menú lateral interactivo y preferencias de espacio
│   └── views/
│       ├── dashboard.view.js         # Panel General ejecutivo con grilla Bento y filtros reactivos
│       ├── incidentes.view.js        # Bandeja y seguimiento de incidentes tecnológicos
│       ├── conocimiento.view.js      # Biblioteca de soluciones verificadas y sincronización
│       └── asistente.view.js         # Consulta inteligente, historial por caso y valoración 1–5
└── tests/
    ├── frontend-unit.test.js         # Pruebas unitarias de paleta, semilla, curvas SVG y servidor estático
    ├── frontend-integration.test.js  # Integración E2E contra el contrato OpenAPI 3.1 de iris-backend
    └── frontend-dom-views.test.js    # Montaje de vistas, justificación editorial y ausencia de URLs técnicas
```

---

## Instalación y Ejecución Local (Sin Docker · `HU11`)

### Requisitos previos
- **Node.js** `v20.0.0` o superior.
- **Backend opcional en vivo:** [`lestergarcia711/iris-backend`](https://github.com/lestergarcia711/iris-backend) corriendo en su puerto configurado (el origen `http://localhost:5500` ya se encuentra habilitado en `CORS_ORIGINS`). Si el backend no está encendido, la plataforma opera automáticamente en **Modo autónomo activo** para demostración inmediata.

### Comandos rápidos

```bash
# 1. Clonar el repositorio
git clone https://github.com/lucaspajarito01/iris-frontend.git
cd iris-frontend

# 2. (Opcional) Configurar variables locales a partir de la plantilla
cp .env.example .env

# 3. Levantar la aplicación web en http://localhost:5500
npm start

# 4. Ejecutar las suites de validación automatizada
npm test
```

---

## Gobernanza Git y Flujo de Ramas

- `main`: Rama estable de entrega final (protegida).
- `develop`: Rama de integración continua del equipo (protegida).
- Ramas atómicas de funcionalidades (`feature/INC-*`) validadas con pruebas automatizadas antes de integrarse en `develop`.
