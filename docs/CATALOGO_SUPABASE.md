# Catálogo de QuéPlan! — integración 2

Rama `catalogo-filtros-supabase2`, integración hecha con la conexión GitHub `ANDY-TONDERSON` a partir del `main` actualizado. Conserva navegación, componentes, paleta y estilos de Cristian.

## Preparación

Copiar `.env.example` a `.env` y ejecutar `npm ci`, `npm run typecheck` y `npm run build`.
La clave `sb_secret_*` **nunca** se incluye en Ionic ni en archivos versionados.

## Modelo

La RPC `public.buscar_lugares` filtra por perfil, categoría, compañía, intención y rango de presupuesto. La búsqueda por texto se realiza localmente sobre los primeros 50 resultados del MVP y NO es una búsqueda exhaustiva de un catálogo más grande.

Los filtros monetarios incluyen rangos de precio que se superponen con el intervalo elegido. Se muestran precios estimados, sin calificaciones ni distancias ficticias. El catálogo de producción contiene únicamente lugares reales; no existe la bandera `es_demostracion`. La ubicación de Cancún no representa una lectura GPS.

## Reproducción de base de datos

La migración original del PR #1 ya se aplicó a Supabase FK. Se incluye aquí como fuente reproducible, no debe ejecutarse de nuevo sobre la BD en producción sin revisión. La migración incremental `supabase/migrations/20261102000000_eliminar_lugares_demostracion.sql` elimina los tres registros DEMO identificados por UUID y la columna `es_demostracion`, y recrea la función RPC sin dicho campo. Se elimina el seed ficticio para evitar repoblar datos irreales. **Orden de despliegue**: primero revisar/mergear el código y las pruebas de este PR, luego aplicar la migración de esquema en Supabase para no romper a clientes antiguos. La eliminación previa de los tres registros no altera la forma de la respuesta y es compatible con `main`.

## Procedencia y colaboración

La base de la consulta SQL y del seed se creó originalmente durante el trabajo asistido del PR #1 y se publicó accidentalmente usando `FranCiscoK18`. Esta rama reimplementa la integración de esos contratos en el frontend actual desde `ANDY-TONDERSON`; no altera la autoría histórica ni reivindica como propios los commits previos. Commits nuevos verificables documentan la integración actual.

## Pruebas

Los tests web de CI instalan, compilan y verifican el catálogo contra Supabase. Se registra aparte la compilación nativa Android; la validación detallada del emulador debe distinguir fallos de conectividad de la app de fallos del inspector de accesibilidad WebView.
