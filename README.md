# Prompt Lab

![Portada de Prompt Lab](docs/promo-4-portada-pc.png)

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
Importa este repositorio en Vercel (sin framework). Las claves van solo en variables de entorno de Vercel (Settings, Environment Variables; los nombres están en `.env.example`). Nunca se guardan en el código.

## Capturas

| Laboratorio | Medidor | Biblioteca |
|---|---|---|
| ![Laboratorio](docs/promo-1-laboratorio.png) | ![Medidor](docs/promo-2-medidor.png) | ![Biblioteca](docs/promo-3-biblioteca.png) |

Portada en móvil: ![Portada móvil](docs/promo-0-portada.png)

## Videos

- [Recorrido en computador](docs/promo-video-pc.mp4)
- [Recorrido en móvil (vertical)](docs/promo-video-movil.mp4)

Las capturas y los videos usan datos de ejemplo.
