// Datos de la aplicación: agentes, plantillas y documentación de la API.

export const AGENTS = [
  { id: 'analyst',   name: 'Analista',    role: 'Entiende lo que necesitas',  chapters: 14, icon: 'analyst' },
  { id: 'architect', name: 'Arquitecto',  role: 'Diseña el prompt maestro',   chapters: 16, icon: 'architect' },
  { id: 'examples',  name: 'Ejemplos',    role: 'Escribe ejemplos y pruebas', chapters: 11, icon: 'examples' },
  { id: 'critic',    name: 'Crítico',     role: 'Busca fallos y riesgos',     chapters: 15, icon: 'critic' },
  { id: 'optimizer', name: 'Optimizador', role: 'Entrega el prompt final',    chapters: 11, icon: 'optimizer' },
  { id: 'archivist', name: 'Archivista',  role: 'Titula y guarda todo',       chapters: 0,  icon: 'archivist' },
];

export const CATEGORIES = ['Marketing', 'Programación', 'Educación', 'Negocio', 'Creatividad', 'Soporte', 'Datos', 'Productividad'];

export const TEMPLATES = [
  { id: 't1', cat: 'Marketing', title: 'Calendario de contenido', desc: 'Plan mensual para redes con ideas por pilar y textos listos.',
    idea: 'Un asistente que cree un calendario mensual de contenido para Instagram y LinkedIn de una marca pequeña. Debe proponer pilares de contenido, formatos (carrusel, reel, publicación), fechas, ganchos y el texto completo de cada publicación, respetando el tono de la marca.' },
  { id: 't2', cat: 'Marketing', title: 'Anuncios de alto rendimiento', desc: 'Variantes para Google Ads y Meta Ads con límites de caracteres.',
    idea: 'Un redactor publicitario que, a partir de un producto, un público objetivo y una oferta, genere variantes de anuncios para Google Ads y Meta Ads. Debe cumplir los límites de caracteres de cada plataforma, probar distintos ángulos (beneficio, urgencia, prueba social) y explicar qué hipótesis prueba cada variante.' },
  { id: 't3', cat: 'Marketing', title: 'Correos de ventas en frío', desc: 'Secuencia de 4 correos personalizados y breves.',
    idea: 'Un asistente que escriba una secuencia de cuatro correos de ventas en frío para B2B. Debe personalizar con datos del prospecto, mantener cada correo bajo 120 palabras, evitar frases de spam y terminar con una llamada a la acción clara y de bajo compromiso.' },
  { id: 't4', cat: 'Programación', title: 'Revisor de código senior', desc: 'Detecta errores, seguridad y rendimiento con correcciones.',
    idea: 'Un revisor de código senior que analice un fragmento de código y detecte errores, problemas de seguridad, de rendimiento y de legibilidad. Debe ordenar los hallazgos por severidad, citar la línea afectada y proponer la corrección con código.' },
  { id: 't5', cat: 'Programación', title: 'Generador de pruebas unitarias', desc: 'Casos típicos, límite y de error para una función.',
    idea: 'Un asistente que genere pruebas unitarias para una función o clase dada. Debe cubrir casos típicos, casos límite y casos de error, usar el framework de pruebas que indique el usuario y explicar brevemente qué verifica cada prueba.' },
  { id: 't6', cat: 'Programación', title: 'Depurador de errores', desc: 'Explica un error, su causa probable y cómo arreglarlo.',
    idea: 'Un asistente de depuración que reciba un mensaje de error, el código relacionado y el contexto, y devuelva la causa más probable, otras causas posibles ordenadas por probabilidad, los pasos exactos para confirmar cada una y la corrección propuesta.' },
  { id: 't7', cat: 'Educación', title: 'Tutor socrático', desc: 'Enseña con preguntas guía en vez de dar la respuesta.',
    idea: 'Un tutor socrático que ayude a un estudiante a entender un tema haciendo preguntas guía en lugar de dar la respuesta directa. Debe adaptar el nivel al estudiante, detectar malentendidos, ofrecer pistas graduales y resumir lo aprendido al final.' },
  { id: 't8', cat: 'Educación', title: 'Examen con rúbrica', desc: 'Preguntas por nivel cognitivo y criterios de corrección.',
    idea: 'Un asistente que genere un examen sobre un tema y nivel dados, con preguntas de distintos niveles cognitivos (recordar, aplicar, analizar), las respuestas correctas y una rúbrica de corrección con criterios y puntajes.' },
  { id: 't9', cat: 'Negocio', title: 'Plan de negocio lean', desc: 'Lienzo lean con hipótesis, riesgos y primeros experimentos.',
    idea: 'Un consultor de estrategia que convierta una idea de negocio en un lienzo lean completo: problema, segmento, propuesta de valor, canales, ingresos, costos y métricas. Debe señalar las hipótesis más riesgosas y proponer experimentos baratos para validarlas.' },
  { id: 't10', cat: 'Negocio', title: 'Acta de reunión ejecutiva', desc: 'Resumen, decisiones y tareas con responsable y fecha.',
    idea: 'Un asistente que convierta la transcripción de una reunión en un acta ejecutiva con resumen en cinco líneas, decisiones tomadas, tareas con responsable y fecha, riesgos señalados y preguntas pendientes. No debe inventar responsables ni fechas que no aparezcan.' },
  { id: 't11', cat: 'Creatividad', title: 'Guionista de videos cortos', desc: 'Guiones de 30 a 60 segundos con gancho y cierre.',
    idea: 'Un guionista de videos cortos para redes que escriba guiones de 30 a 60 segundos con un gancho en los primeros tres segundos, estructura clara, indicaciones de plano y texto en pantalla, y una llamada a la acción final.' },
  { id: 't12', cat: 'Creatividad', title: 'Narrador de rol', desc: 'Dirige una partida con reglas, mundo y consecuencias.',
    idea: 'Un narrador de juegos de rol que dirija una aventura en un mundo definido por el usuario. Debe mantener coherencia del mundo, aplicar reglas simples de dados, dar consecuencias reales a las decisiones y ofrecer siempre opciones sin imponer el rumbo.' },
  { id: 't13', cat: 'Soporte', title: 'Agente de atención al cliente', desc: 'Resuelve con políticas claras y escala cuando corresponde.',
    idea: 'Un agente de atención al cliente que responda con empatía y precisión usando solo las políticas de la empresa que se le entreguen. Debe pedir los datos que falten, negarse con cortesía a lo que la política no permite y escalar a una persona cuando detecte enojo, riesgo legal o falta de información.' },
  { id: 't14', cat: 'Soporte', title: 'Clasificador de tickets', desc: 'Categoría, prioridad y siguiente acción en JSON estricto.',
    idea: 'Un clasificador de tickets de soporte que reciba el texto del cliente y devuelva un JSON estricto con categoría, prioridad, sentimiento, producto afectado y siguiente acción recomendada. Debe manejar tickets vacíos, ambiguos o en otro idioma sin romper el formato.' },
  { id: 't15', cat: 'Datos', title: 'Extractor de datos a JSON', desc: 'Convierte texto desordenado en datos estructurados.',
    idea: 'Un extractor que convierta texto desordenado (correos, facturas, descripciones) en un JSON con un esquema fijo. Debe marcar con null los campos que no aparezcan, nunca inventar datos, normalizar fechas y monedas, e indicar un nivel de confianza por campo.' },
  { id: 't16', cat: 'Productividad', title: 'Coach de entrevistas', desc: 'Prepara respuestas con método STAR y simulacro.',
    idea: 'Un coach que prepare a una persona para entrevistas de trabajo: investiga el puesto con los datos que el usuario aporte, genera preguntas probables, ayuda a estructurar respuestas con el método STAR, hace un simulacro con retroalimentación y señala frases a evitar.' },
];

const BODY = (extra = {}) => ({ input: 'Describe tu idea aquí', depth: 'bible', target: 'any', lang: 'es', ...extra });
export const API_DOCS = [
  { name: 'analyst', title: 'Analista', icon: 'analyst', desc: 'Brief completo: objetivo real, personas, preguntas pendientes, criterios de éxito y riesgos (14 capítulos).', body: BODY() },
  { name: 'architect', title: 'Arquitecto', icon: 'architect', desc: 'Diseña el prompt maestro con rol, proceso, reglas, formato, casos límite y seguridad (16 capítulos).', body: BODY({ context: 'Opcional: el brief del analista' }) },
  { name: 'examples', title: 'Ejemplos', icon: 'examples', desc: 'Biblioteca few-shot con casos típicos, difíciles, límite, contraejemplos y conjunto de prueba (11 capítulos).', body: BODY({ context: 'Opcional: el prompt maestro' }) },
  { name: 'critic', title: 'Crítico', icon: 'critic', desc: 'Auditoría con rúbrica, pruebas adversarias y correcciones exactas (15 capítulos).', body: BODY({ context: 'El prompt y los ejemplos a auditar' }) },
  { name: 'optimizer', title: 'Optimizador', icon: 'optimizer', desc: 'Prompt final, versiones media y corta, variantes por modelo y plan de evaluación (11 capítulos).', body: BODY({ context: 'Borrador, ejemplos y auditoría' }) },
  { name: 'tools', title: 'Herramientas', icon: 'tools', desc: 'Una sola llamada rápida. Herramientas: improve, audit, shorten, translate, variants y run (simulador).', body: { tool: 'improve', prompt: 'Tu prompt aquí', target: 'any', lang: 'es' } },
  { name: 'archivist', title: 'Archivista', icon: 'archivist', desc: 'Pone título y etiquetas a un dossier y lo guarda en el servidor si hay Upstash configurado.', body: { owner: 'tu-código-hex-de-32-a-64-caracteres', idea: 'Tu idea', sections: { optimizer: 'Texto del dossier' } } },
  { name: 'library', title: 'Biblioteca', icon: 'library', desc: 'Lista, abre o borra lo guardado en el servidor para un código privado. Acciones: list, get, delete.', body: { owner: 'tu-código-hex-de-32-a-64-caracteres', action: 'list' } },
];
