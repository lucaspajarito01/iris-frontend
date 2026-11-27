# Guía de Contribución y Conventional Commits

Todos los commits deben seguir el formato:
`<tipo>(<alcance opcional>): <descripción breve en imperativo>`

## Tipos permitidos
- `feat:` Nueva funcionalidad.
- `fix:` Corrección de un error.
- `docs:` Cambios solo en documentación.
- `style:` Formato, espacios, punto y coma (sin cambios de lógica).
- `refactor:` Mejora de código sin cambiar comportamiento.
- `test:` Agregar o corregir pruebas.
- `chore:` Tareas de mantenimiento, dependencias o configuración.

## Ejemplos
- `feat(auth): agregar validación de JWT`
- `fix(login): corregir redirección tras error 401`
- `docs: actualizar instrucciones en README`