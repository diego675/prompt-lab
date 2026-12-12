# Prompt Lab

Escribe una idea y un equipo de agentes independientes la convierte en un prompt largo, estructurado y listo para producción.

## Pestañas
- **Laboratorio**: analista, arquitecto, ejemplos, crítico y optimizador trabajan por separado; el archivista guarda todo. Profundidad Estándar, Biblia o Extrema; reanuda solo si el proveedor se satura.
- **Plantillas**: 16 ideas listas y las tuyas.
- **Herramientas**: express (idea a prompt en una llamada), medidor de calidad, comparador, mejorar, auditar, acortar, traducir, variantes, simulador y rellenar variables.
- **Biblioteca**: búsqueda, favoritos, etiquetas, copia de seguridad.
- **API**: documentación con ejemplos curl y JavaScript.
- **Buscador** (Ctrl o ⌘ + K) para saltar a cualquier sección o herramienta.
- **Ajustes**: tema, mar de nanobots (completo, suave, apagado), valores por defecto y uso diario.

## API (POST JSON)
`/api/analyst`, `/api/architect`, `/api/examples`, `/api/critic`, `/api/optimizer`, `/api/tools`, `/api/archivist`, `/api/library`, `/api/health`.

## Despliegue
Importa este repositorio en Vercel (sin framework). Las claves van en `api/_lib/config.js` o, mejor, en variables de entorno (`.env.example`). Mantén el repositorio privado si dejas claves en `config.js`.
