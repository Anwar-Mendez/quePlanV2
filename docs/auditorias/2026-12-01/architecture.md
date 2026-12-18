# Arquitectura y alcance de QuéPlan!

> Instantánea histórica del commit `fecac4a` (auditoría del 1 de diciembre de 2026). El esquema base y las políticas se recuperaron el 10 de diciembre y varias observaciones se corrigieron después; consulta `REMEDIACION.md` y el estado actual en `AGENTS.md`.

QuéPlan! es un cliente Ionic/React/Capacitor para un catálogo público de lugares. Usa una clave publicable de Supabase. No implementa sesiones de cuentas en la app. Las migraciones sí definen privilegios sobre tablas de cuentas para el rol autenticado.

| Superficie | Datos y controles visibles |
| --- | --- |
| Explorar, Mapa, Detalle | RPCs V1 y V2, lecturas directas de lugares e imágenes mediante Data API. V2 filtra lugares activos en SQL. El acceso directo depende de RLS. El cliente usa URLs públicas de Storage. |
| Búsqueda híbrida | Edge pública con límites de cuerpo y campos, una cuota global y RPC de servidor. Plan tiene respaldo en catálogo V2. |
| Embeddings | Worker con token aleatorio, hash, caducidad, reclamación atómica y publicación ligada a la revisión. Cron envía el token temporal en cabecera mediante pg_net. |
| Dispositivo | GPS tras acción explícita. Mapa recarga teselas externas según el visor y Plan ordena localmente. Perfil persiste texto libre y puede enviarlo para inferencia. Cola offline con filtros estructurados. |
| CI y distribución | Integración con npm, GitHub Actions y Supabase. iOS y Android generan artefactos de prueba; firma Android se prepara aparte. OTA es una simulación. |

Las fronteras anteriores motivaron revisar las guías HTTP, cliente, disponibilidad, aislamiento, móvil y cadena de suministro. Se revisaron los objetos Git de fecac4a sin ejecutar código del repositorio. El esquema base y las políticas completas no están versionados. Las auditorías históricas en docs son antecedentes sin ledger compatible.