# Sistema inteligente de análisis de incidentes

El proyecto propone una aplicación web que centraliza los incidentes, mantiene una base
de conocimiento de soluciones verificadas y ofrece asistencia inteligente: a partir de la
descripción de un incidente, el sistema genera su embedding, recupera de Qdrant las
soluciones más parecidas y, mediante una arquitectura RAG orquestada en n8n, redacta
una orientación técnica fundamentada únicamente en esas fuentes. Si no hay respaldo
suficiente, el sistema lo reconoce en lugar de inventar. Además, un módulo analítico
central calcula con SQL real indicadores y tendencias (distribución por categoría, tasa de
resolución, tiempos promedio, categorías recurrentes) que se visualizan en un dashboard
interactivo.

## Requisitos previos
- Node.js (v18+) / [otra tecnología]

## Instalación y ejecución
1. Clonar el repositorio.
2. Instalar dependencias (`npm install`).
3. Configurar variables de entorno (`.env`).
4. Ejecutar el proyecto (`npm run dev`).

## Flujo de ramas
- `main`: Producción.
- `develop`: Integración.
- `feature/*`, `fix/*`: Ramas de trabajo que hacen Pull Request hacia `develop`.