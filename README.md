# IRIS Frontend · Plataforma Inteligente de Soporte y Analítica Operativa

Aplicación web modular construida en **HTML5, CSS3 y JavaScript puro (ES2022+ sin dependencias externas)** bajo el modelo visual **Ejecutivo Liquid-Glass**, diseñada como interfaz oficial orientada al cliente dentro del ecosistema **IRIS** (`Frontend → Express API REST → MySQL 8 / n8n / Qdrant / Gemini`).

> **Seguridad Perimetral y Experiencia Limpia (`RNF01`):** Este repositorio jamás almacena claves secretas, nunca invoca directamente a `n8n`, `Qdrant` ni proveedores de IA desde el navegador, y nunca expone rutas internas ni direcciones técnicas (`http://localhost:3000/api/v1`) en la interfaz visible del usuario. Todas las peticiones autenticadas viajan con `credentials: 'include'` mediante cookie `httpOnly`.

---

## Modelo Visual Liquid-Glass, Tema Dual y Paleta Oficial

La interfaz emplea contenedores flotantes de cristal esmerilado (`backdrop-filter: blur(22px)`), botones de navegación en píldora elevada, justificación editorial de textos (`text-align: justify`), **Modo Oscuro / Modo Claro** y los **6 colores oficiales** del proyecto:

| Variable CSS | Hexadecimal | Aplicación en Modo Oscuro | Aplicación en Modo Claro (`body.theme-light`) |
|---|---|---|---|
| `--iris-c1` | `#06141B` | Fondo profundo base (*Abyss*) y pistas de gráficos | Texto primario nítido, encabezados y contrastes fuertes |
| `--iris-c2` | `#11212D` | Contenedores flotantes esmerilados, menú lateral y modales | Botones primarios, píldoras activas y cabecera hero |
| `--iris-c3` | `#253745` | Píldoras de menú, tarjetas interiores y cabeceras de tabla | Texto secundario, subtítulos y etiquetas de formulario |
| `--iris-c4` | `#4A5C6A` | Bordes esmerilados, divisores sutiles y rejillas | Bordes técnicos, divisores y acentos medios |
| `--iris-c5` | `#9BA8AB` | Texto secundario, subtítulos, leyendas y metadatos | Superficies intermedias, gradientes suaves y fondos de apoyo |
| `--iris-c6` | `#CCD0CF` | Texto primario de alto contraste, cifras KPI y títulos | Lienzo diurno principal y superficies claras esmeriladas |

---

## Control de Acceso, Login y Tres Interfaces por Rol

1. **Autenticación y Registro (`#/login`):**
   - Pantalla de ingreso y creación de cuentas conectada a `/api/v1/auth/login`, `/api/v1/auth/registro`, `/api/v1/auth/yo` y `/api/v1/auth/logout` con cookie de sesión `httpOnly`.
   - Guardián de rutas en `js/app.js` que valida sesión y sincronización en vivo con el servidor; si el backend no está en ejecución o la base de datos no está sincronizada, bloquea la operación sin utilizar datos simulados.

2. **Interfaz de Usuario (`rol: usuario` → `#/mi-soporte`):**
   - **Panel de Asistencia:** Envío de solicitudes indicando **título**, **área tecnológica** y **descripción** (el administrador asigna prioridad y estado) junto con seguimiento de estado en tiempo real.
   - **Asistente IA Integrado:** Consulta directa al Asistente Inteligente dentro de la misma vista para recibir orientación basada en guías verificadas.
   - **Sugerencias de Guías:** Formulario para documentar incidentes resueltos (descripción, síntomas frecuentes, causa identificada y solución) y enviarlos al panel del administrador para su aprobación o rechazo.

3. **Interfaz de Técnico / Experto (`rol: tecnico` | `experto` → `#/mi-desempeno`):**
   - Visualiza únicamente las **solicitudes asignadas a su cuenta**, ordenadas con **las más críticas primero**, con capacidad de actualizar estado y consultar al **Asistente IA**.
   - **Métricas Propias:** 4 tarjetas KPI y 4 gráficas interactivas de desempeño calculadas exclusivamente sobre sus casos asignados.
   - Puede aportar nuevas guías al catálogo como sugerencias para revisión administrativa (sin aprobar sugerencias ajenas).

4. **Interfaz de Administrador / Jefe de Soporte (`rol: admin` | `jefe_soporte` → `#/dashboard`):**
   - **Panel General (`#/dashboard` · `INC-24`):** 4 tarjetas KPI, filtros reactivos por fecha, área y prioridad, y 4 gráficos interactivos en JS puro + SVG (curva suave Bézier, barras cápsula, anillo segmentado y tiempos promedio por área).
   - **Pendientes y Sugerencias de Guías (`#/pendientes`):** Ventana dedicada para revisar solicitudes abiertas/en progreso, asignarles **prioridad** y **estado**, y **aceptar o declinar** sugerencias de guías enviadas por usuarios y técnicos.
   - **Gestión de Incidentes (`#/incidentes` · `INC-20`):** Bandeja completa ordenada automáticamente por estado activo y criticidad (**Crítica → Alta → Media → Baja** primero), sin selector manual de responsable (asignado automáticamente al administrador único).
   - **Base de Conocimiento (`#/conocimiento`):** Catálogo de guías verificadas, edición, verificación y sincronización con el buscador inteligente (`POST /api/v1/articulos/indexar`).
   - **Roles y Áreas Tecnológicas (`#/administracion`):** Asignación de roles por usuario (`usuario`, `tecnico`, `experto`, `jefe_soporte`, `admin`), creación de cuentas técnicas y alta de nuevas áreas tecnológicas.
   - **Asistente Inteligente (`#/asistente` · `INC-26`):** Orientación paso a paso con fuentes verificadas, historial por caso y calificación de `1` a `5` estrellas.

5. **Ajustes de Perfil y Apariencia (`#/perfil` · todos los roles):**
   - Actualización de nombre completo, correo electrónico y contraseña, además de conmutador inmediato entre **Modo Oscuro** y **Modo Claro** y cierre seguro de sesión.

---

## Estructura del Proyecto

```text
iris-frontend/
├── index.html                        # Shell SPA Liquid-Glass con menú dinámico por rol
├── server.mjs                        # Servidor HTTP estático nativo Node.js (puerto 5500 por defecto)
├── package.json                      # Scripts start, dev y test (ES Modules, cero dependencias externas)
├── .env.example                      # Variables opcionales de puerto y conexión interna al backend
├── AI_USAGE.md                       # Registro transparente de herramientas de IA y verificación (HU12)
├── css/
│   └── styles.css                    # Sistema visual Liquid-Glass oscuro/claro responsive (1512 / 834 / 390 px)
├── js/
│   ├── config.js                     # Paleta oficial, roles, tema, rutas y preferencias locales
│   ├── api.js                        # Cliente HTTP estricto con credentials: 'include' hacia el backend
│   ├── ui.js                         # Componentes DOM seguros contra XSS, iconos SVG, tablas y modales
│   ├── charts.js                     # 4 gráficos ejecutivos en JavaScript puro + SVG
│   ├── analytics-engine.js           # Motor determinista de los 7 indicadores SQL
│   ├── app.js                        # Enrutador SPA, guardián por rol y verificación de sincronización
│   └── views/
│       ├── login.view.js             # Acceso y registro de cuentas por rol
│       ├── perfil.view.js            # Ajustes personales, contraseña y modo claro/oscuro
│       ├── usuario.view.js           # Portal de usuario: asistencia, IA directa y sugerencia de guías
│       ├── tecnico.view.js           # Panel de técnico/experto: casos asignados y métricas propias
│       ├── admin-gestion.view.js     # Pendientes con prioridad, bandeja de guías, roles y áreas
│       ├── dashboard.view.js         # Panel General ejecutivo con grilla Bento
│       ├── incidentes.view.js        # Bandeja de incidentes ordenada por criticidad
│       ├── conocimiento.view.js      # Biblioteca de soluciones verificadas y sincronización
│       └── asistente.view.js         # Consulta inteligente, historial por caso y valoración 1–5
└── tests/
    ├── support/test-fixtures.js      # Datos aislados exclusivamente para pruebas automatizadas
    ├── frontend-unit.test.js         # Pruebas unitarias de paleta, curvas SVG y control por rol
    ├── frontend-integration.test.js  # Integración E2E contra el contrato OpenAPI 3.1 y bloqueo sin backend
    └── frontend-dom-views.test.js    # Montaje de todas las vistas por rol y ausencia de URLs técnicas
```

---

## Requisitos e Instalación Local (Sin Docker · `HU11`)

- **Node.js** `v20.0.0` o superior.
- **Backend obligatorio en vivo:** `iris-backend` ejecutándose y sincronizado en `http://localhost:3000` (`CORS_ORIGINS` autoriza `http://localhost:5500` con `credentials: true`). La interfaz bloquea la operación si el servidor central o su base de datos no están disponibles.

```bash
# 1. Clonar el repositorio
git clone https://github.com/lucaspajarito01/iris-frontend.git
cd iris-frontend

# 2. (Opcional) Configurar variables locales
cp .env.example .env

# 3. Iniciar la aplicación web en http://localhost:5500
npm start

# 4. Ejecutar la suite completa de pruebas automatizadas
npm test
```

---

## Flujo de Ramas y Convenciones Git

- `main`: Rama estable de entrega final (protegida).
- `develop`: Rama de integración continua del equipo (protegida).
- Ramas atómicas integradas por Pull Request hacia `develop`:
  - `feature/INC-12-estructura-frontend`, `feature/INC-20-incidentes-conocimiento`, `feature/INC-24-dashboard-analitico`, `feature/INC-26-asistente-experiencia-cliente`
  - `feature/auth-roles-perfil-tema`: Autenticación, sesión, perfil y tema claro/oscuro.
  - `feature/interfaces-usuario-tecnico-admin`: Interfaces diferenciadas por rol y administración de pendientes, roles y áreas.
  - `test/roles-auth-ui`: Pruebas automatizadas por rol, validación visual y documentación actualizada.
