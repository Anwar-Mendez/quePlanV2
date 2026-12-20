# Colecciones REST — Fase 3

Tarjeta: https://trello.com/c/rznG3vCR. Responsable: Francisco. QA: Bryan.

## Importar y ejecutar en Postman

1. Importar `queplan-rest.postman_collection.json` y `queplan-public.postman_environment.json`.
2. Seleccionar el entorno QuéPlan! — público y completar **las dos** variables con el proyecto QA: `supabase_url` con su URL (por ejemplo `https://abcdwxyz.supabase.co`) y `publishable_key` con la clave publicable (Dashboard → API Keys). El entorno importado trae el placeholder `https://TU-PROYECTO-QA.supabase.co`, no el proyecto compartido de la app; mientras siga ahí (o falte la clave), el script previo **registra una aserción fallida** y no envía la solicitud actual ni las siguientes: la ejecución termina con fallo, no con éxito. No usar service_role, secret key ni JWT de un usuario.
3. Ejecutar la colección completa en orden con Collection Runner. El GET inicial guarda el ID real de un lugar para la ficha. Verificar resultados en Tests y exportar evidencia sin secretos.
4. La colección contiene 13 solicitudes y aserciones sobre HTTP, datos y permisos. Las operaciones PATCH/DELETE negativas usan id=is.null (PK NOT NULL) de modo que no coinciden con ningún lugar aun si el permiso estuviera mal configurado. No probar altas o PUT con permisos administrativos en producción.

Con Node 22, ejecutar desde raíz. Primero expón las dos variables públicas del proyecto QA
(copia `.env.qa.example` a `.env.qa`, que no se versiona, y cárgalo en la sesión); si ya las
tienes exportadas, este paso es opcional:

```bash
set -a; . ./.env.qa; set +a
mkdir -p artifacts/postman
npx --yes newman@6.2.3 run docs/postman/queplan-rest.postman_collection.json \
  -e docs/postman/queplan-public.postman_environment.json \
  --env-var "supabase_url=$VITE_SUPABASE_URL" \
  --env-var "publishable_key=$VITE_SUPABASE_PUBLISHABLE_KEY" \
  -r cli,junit --reporter-junit-export artifacts/postman/rest.xml
```

El comando toma `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` del entorno ya exportado; si faltan, `--env-var` las deja vacías y el script previo registra el fallo sin enviar solicitudes ni usar el placeholder importado. No uses el proyecto compartido de la app. Si el entorno de Postman apunta a otra URL, `supabase_url` la sobreescribe. Se consumen tres búsquedas válidas de la cuota global de la Edge Function; evitar repetir sin necesidad. El segundo POST simula el reenvío del mismo contexto; no acredita persistencia nativa ni entrega exactamente una vez. Para comprobar eso se requiere Android e integración de Anwar/Abad.

## CRUD autorizado aislado

El catálogo de producción es de lectura. No conceder permisos de escritura para cumplir una demostración académica. La segunda colección, `queplan-crud-qa.postman_collection.json`, opera exclusivamente contra `http://127.0.0.1:54390/qa_registros`, en PostgreSQL + PostgREST aislados. No replica el esquema productivo ni requiere acceso a Supabase. La prueba usa rol qa_writer con RLS, JWT temporal y una fila sintética de UUID aleatorio. Anónimo no tiene permisos.

Requiere Docker Compose y Node 22:

```bash
bash docs/postman/run-crud-qa.sh
```

El script genera contraseñas y JWT efímeros, inicia contenedores con proyecto único, ejecuta GET anónimo denegado, POST, GET, PUT, PATCH, DELETE por PK y GET de confirmación; destruye los contenedores y el volumen al finalizar incluso si falla Newman. No requiere token de servicio. El puerto se vincula solo a loopback. No reutilizar este esquema/política de laboratorio para datos de usuarios. Si se importa manualmente la colección CRUD, primero hay que tener el laboratorio local en ejecución y un JWT de qa_writer vigente; el script automatiza ambos.

PostgREST admite PATCH para cambios parciales y PUT para upsert de una sola fila cuando el filtro contiene todas las columnas de PK mediante igualdad y el cuerpo incluye todas las columnas. Esta colección utiliza ambos, sin afirmar que QuéPlan! tenga un endpoint PUT público. Referencia: https://docs.postgrest.org/en/v12/references/api/tables_views.html

## Evidencias y cierre

- PR #55: catálogo web (incluye smoke HTTP híbrido, catálogo real, fotos y detalle) aprobado: https://github.com/ANDY-TONDERSON/quePlan/actions/runs/46560254903. Android debug aprobado: https://github.com/ANDY-TONDERSON/quePlan/actions/runs/46560254790. Son evidencias previas, no la ejecución Newman de esta colección.
- Validación anterior de permisos SQL y conteos en [contrato de sincronización](../CONTRATO_SINCRONIZACION_OFFLINE.md).
- Workflow Postman REST E3: dos jobs independientes, con artefactos JUnit rest.xml y crud.xml (no exportar tokens ni reportes completos con cabeceras). Registrar sus enlaces y resultados cuando finalicen. El job `public-rest` solo ejecuta Newman con `workflow_dispatch` y con `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` configurados: aunque ambos secretos existan, una ejecución por `pull_request` no produce `rest.xml`, así que el check del PR no sirve como evidencia REST. Sin secretos (por ejemplo, PRs de forks) también se omite y no se usa el proyecto de producción como respaldo. El job `isolated-crud` sí corre en el PR porque no depende de Supabase.
- La prueba de reconexión real del teléfono, revisión independiente y QA de Bryan permanecen separadas.
- No se han ejecutado las nuevas colecciones en el entorno de trabajo: no tiene Docker ni resolución DNS de Supabase. Los checks del nuevo PR son la evidencia requerida, no asumir aprobación.

Documentación oficial Newman: https://learning.postman.com/docs/collections/using-newman-cli/newman-options
