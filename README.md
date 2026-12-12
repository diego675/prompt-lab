# Prompt Lab

Una página con **6 APIs independientes**, cada una con su propio prompt de sistema, como un equipo de prompt engineers.

| API | Rol |
|---|---|
| `/api/analyst` | Analista: brief completo (objetivo, personas, 20+ preguntas, riesgos…) |
| `/api/architect` | Arquitecto: diseña y ensambla el **prompt maestro** |
| `/api/examples` | Ejemplos: biblioteca few-shot con casos típicos, difíciles, límite y contraejemplos |
| `/api/critic` | Crítico: auditoría, rúbrica y pruebas adversarias |
| `/api/optimizer` | Optimizador: prompt final, versiones media/corta, variantes por modelo |
| `/api/archivist` | **Archivista**: pone título y etiquetas y guarda todo automáticamente |
| `/api/library` | Biblioteca privada: listar, abrir y borrar lo guardado |
| `/api/health` | Estado del servicio (para monitoreo) |

## Cómo funcionan las novedades

**Prompts tipo "Biblia".** Cada agente escribe en capítulos numerados con listas mínimas (p. ej. 20+ preguntas, 15+ casos límite). Cuando el modelo se corta por su límite de salida, el cliente pide automáticamente la siguiente parte (hasta 10 por agente). El servidor le da al modelo el esquema de capítulos y el final del texto para que continúe sin repetirse. El botón **Seguir escribiendo** de cada tarjeta agrega capítulos nuevos.

**Guardado automático.** Al terminar el equipo, el Archivista genera título y etiquetas y guarda el documento: siempre en tu navegador y, si configuras Upstash, también en el servidor. Todo aparece en la **Biblioteca**, con descarga en `.md`. Cada navegador tiene un código secreto; solo con ese código se accede a lo guardado en el servidor (puedes copiarlo y usarlo en otro dispositivo).

**Agendar / reanudar lo que no termina.** El avance de cada parte se guarda en tu navegador. Si el proveedor responde "ocupado" o sin cuota, el cliente reintenta (5 s, 15 s, 40 s) y luego programa una reanudación automática a los 5 minutos, hasta 6 veces. Si cierras la pestaña, al volver aparece "Tienes un trabajo sin terminar" con **Reanudar**.

## Links para sacar las APIs (claves)

| Qué | Link | Para qué |
|---|---|---|
| Google AI Studio | https://aistudio.google.com/apikey | Clave de Gemini (principal recomendado) |
| Límites de tu proyecto Gemini | https://aistudio.google.com/rate-limit | Ver tus cuotas reales y el ID exacto del modelo |
| Groq | https://console.groq.com/keys | Clave de respaldo (muy rápido, pero ~8K tokens/min gratis) |
| OpenRouter | https://openrouter.ai/keys | Alternativa (modelos `:free`, ~50 pedidos/día sin créditos) |
| Upstash | https://console.upstash.com | Base de datos Redis gratis para guardar en servidor |
| Vercel | https://vercel.com/new | Alojar la página y las APIs 24/7 |
| GitHub | https://github.com/new | Repositorio que Vercel despliega |

## Desplegar gratis

1. Crea las claves de arriba (mínimo una de modelo).
2. Sube esta carpeta a un repositorio de GitHub (sin `.env`).
3. En Vercel: **Add New > Project** y elige el repo.
4. En **Settings > Environment Variables** carga las variables de `.env.example`.
5. Deploy. Para guardar en servidor: crea una base en Upstash y pega `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`.

Local: `npm i -g vercel && vercel dev`.

## Límites que debes conocer (verificados en diciembre de 2026)

- **Groq gratis**: los modelos gratis listados tienen unos 8K tokens por minuto y 200K por día. Sirve de respaldo, pero se queda corto para Biblias largas.
- **Gemini gratis**: Google ya no publica una tabla fija de límites; míralos en AI Studio. Fuentes de terceros hablan de unos 250K tokens/min en Flash, pero con pocos pedidos por día en algunos modelos. Los modelos Pro pueden no ser gratis.
- **OpenRouter gratis**: 20 pedidos/min y 50/día (1000/día si compraste al menos 10 créditos).
- **Upstash gratis**: 250 MB, 500K comandos al mes. El servidor guarda hasta 2 millones de caracteres por documento.
- **Vercel Hobby**: las funciones duran hasta 60 s (por eso cada parte es corta) y los cron jobs solo pueden correr **una vez al día**.
- **"Agendar" depende de tu pestaña**: la reanudación automática funciona mientras la página siga abierta. Un agendador de servidor que siga trabajando con la pestaña cerrada necesita cron por minuto (plan Pro de Vercel) o una cola externa.
- Una "Biblia" real de cientos de miles de palabras puede agotar la cuota gratis de un día. Un equipo completo suele consumir varias decenas de llamadas.

## Seguridad incluida

- Las claves del modelo viven solo en el servidor.
- Solo `POST` con JSON y mismo origen; límite de tamaño y de solicitudes por IP (60 por minuto).
- Entradas encapsuladas en etiquetas y reglas anti prompt-injection en cada agente.
- Cabeceras de seguridad (CSP estricta, HSTS, nosniff, sin iframes) y salida con `textContent` (sin XSS).
- La biblioteca del servidor está separada por código secreto; en Upstash solo se guarda el hash del código.
- Sin login: quien tenga tu código accede a tu biblioteca, y cualquiera con la URL puede gastar tu cuota. Si lo haces público, agrega CAPTCHA (Cloudflare Turnstile es gratis) o login.
