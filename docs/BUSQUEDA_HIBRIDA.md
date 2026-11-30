# Búsqueda vectorial híbrida — QuéPlan!

Actividad #17: https://trello.com/c/mF2L5WTO. Migración remota aplicada 20261130023845. Función Edge buscar-lugares-hibrido v1.

## Contrato
POST /functions/v1/buscar-lugares-hibrido con publishable key (sin secretos). Campos opcionales: audience, company, intention, category, minBudget, maxBudget, query (máximo 300 caracteres), limit (1–50, servidor 10; servicio QA 3). Slugs del catálogo V2. No enviar datos personales, GPS ni vectores. Solo/familia/explorar son valores reconocidos pero todavía no tienen etiquetas en el seed; pueden devolver vacío. El presupuesto es MXN estimado por persona.

El servidor construye el contexto con perfil, compañía, intención, categoría y texto, genera un embedding gte-small 384D normalizado y filtra primero usando buscar_lugares_v2 (hasta 50 candidatos). Luego compara con vectores compatibles mediante 1 - distancia coseno. Orden descendente, nulos al final, desempate por mínimo de precio, nombre e ID. No es probabilidad ni porcentaje de satisfacción. No hay umbral de relevancia ni razones generadas en esta tarea.

Respuesta: modo hibrido (al menos una puntuación real), catalogo (fallback sin puntuaciones), vacio (sin coincidencias), motivo_fallback nullable, resultados (contrato CatalogPlace + similitud nullable). Un resultado sin score nunca debe presentarse como vectorial. Sin contexto, sin embeddings compatibles o error de inferencia, el fallback se indica explícitamente. HTTP 400 datos inválidos, 413 tamaño, 429 cuota, 503 servicio no disponible.

## Seguridad y límites
RPC y vectores privados, service_role solo en Edge. Endpoint deliberadamente público para MVP sin cuentas, CORS abierto, validación estricta de cuerpo (4096 bytes), cuota global atómica 30/minuto y 500/día UTC. No equivale a rate limit por usuario; un tercero puede consumir cuota. Producción requiere protección adicional. No modifica catálogo ni perfiles. La sincronización de vectores ante ediciones es otra tarjeta; no garantiza frescura hasta entonces. gte-small presenta limitaciones multilingües y aviso de posible deprecación.

## QA
En /test se mantiene la búsqueda convencional y se añade botón separado Probar búsqueda híbrida. No se conecta Inicio o Plan. Ejecutar node scripts/hybrid-smoke.mjs con VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY configurados. CI ejecuta el smoke HTTP real. No utilizar credenciales privadas.

Evidencia real del 29 de noviembre: residente/pareja/comer-conversar/150–400, texto cafetería tranquila para conversar: Sugart 0.897570, Macchinetta 0.887147, Millos 0.876511. Amigos/crear-aprender: Divino Pinto 0.890818. Máximo 200: Macchinetta; máximo 50: vacío. Sin contexto: catálogo; rango invertido: 400. SQL con vector incompatible de 2 dimensiones: catálogo/sin_embeddings_compatibles. Prueba transaccional de cuota al límite: reserva adicional false y rollback. Permisos de cliente denegados. Los resultados cambian si cambia el catálogo; no son benchmark de calidad semántica.
