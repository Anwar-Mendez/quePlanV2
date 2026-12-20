# Catálogo de QuéPlan! — contrato V2

Integración actual del catálogo en `main`, hecha con la conexión GitHub `ANDY-TONDERSON`. Conserva navegación, componentes, paleta y estilos de Cristian.

## Preparación

Copiar `.env.example` a `.env` y ejecutar `npm ci`, `npm run typecheck` y `npm run build`.
La clave `sb_secret_*` **nunca** se incluye en Ionic ni en archivos versionados.

## Modelo

La aplicación actual utiliza la RPC `public.buscar_lugares_v2`, que filtra por perfil, categoría, compañía, intención y rango de presupuesto. La RPC anterior se conserva para clientes publicados, pero mantiene su comportamiento histórico.

**Estado al 30 de noviembre de 2026:** el catálogo tiene 30 lugares activos (31 registros; el Planetario Ka’Yok’ permanece inactivo por remodelación). Los 24 lugares de los lotes 1–4 se publicaron con scripts operativos de `supabase/scripts/`; no forman parte de las migraciones ni de un seed automático. La verificación de producción se hizo con la publishable key y devolvió 30 activos. La búsqueda por texto se realiza localmente sobre los primeros 50 resultados del MVP y NO es una búsqueda exhaustiva de un catálogo más grande.

El presupuesto se expresa en MXN enteros **por persona**, como estimación. Si existe máximo solicitado, `precio_max_mxn` debe ser menor o igual al máximo; el mínimo solicitado descarta lugares cuyo máximo esté por debajo del mínimo. Un lugar más barato en su límite inferior puede coincidir. V2 aplica esa regla; la RPC V1 conservada para clientes publicados usa la regla histórica `precio_min_mxn <= p_presupuesto_max`, así que ambas versiones pueden devolver resultados distintos con el mismo presupuesto. Cualquier filtro presupuestario excluye rangos con alguno de sus extremos desconocido. Sin presupuesto, esos lugares sí aparecen. La aplicación rechaza valores negativos, decimales, fuera de rango e intervalos invertidos; la RPC devuelve cero filas para rangos negativos o invertidos. Se muestran precios estimados, sin calificaciones ni distancias ficticias. El catálogo de producción contiene únicamente lugares reales; no existe la bandera `es_demostracion`. La ubicación de Cancún no representa una lectura GPS.

## Contrato para frontend y recomendador

Llamar con POST a `/rest/v1/rpc/buscar_lugares_v2` y la publishable key en `apikey`; no usar credenciales de servidor. Todos los filtros son opcionales; enviar null para omitirlos.

| Parámetro | Valores vigentes |
| --- | --- |
| p_publico_objetivo | residente, turista (también coinciden lugares ambos) |
| p_categoria_slug | cafeterias, restaurantes, playas, experiencias-creativas, naturaleza-aventura |
| p_compania_slug | pareja, amigos |
| p_intencion_slug | comer-conversar, relajarse, crear-aprender |
| p_presupuesto_min / p_presupuesto_max | entero MXN por persona o null |
| p_limite | predeterminado 20, acotado a 1–50 |

Los slugs deben coincidir con los catálogos de Supabase: los anteriores son los comprobados al 29 de noviembre de 2026, no una lista permanente. Las etiquetas de ambiente (p. ej. creativo) no son filtros de intención o compañía.

La respuesta conserva id (UUID real), nombre, descripcion, direccion, precio_min_mxn, precio_max_mxn, duracion_minutos, horarios_texto, publico_objetivo, categorias y etiquetas (nombres). Añade:

| Campo | Tipo y semántica |
| --- | --- |
| latitud, longitud | número WGS84 en grados o null |
| portada_ruta | ruta relativa en el bucket imagenes-lugares o null |
| imagenes_rutas | string[], portada primero y luego orden/id |
| categorias_slugs, etiquetas_slugs | string[], ordenados por slug; etiquetas de todos los tipos |

`getCatalogImageUrl` construye la URL pública del bucket; `toCatalogCardPlace` expone imageUrl, imageUrls, latitude y longitude sin cambiar la navegación. No inventar fotos, coordenadas ni precios. Un lugar sin portada debe usar el estado vacío de la UI. Inicio (`/explore`) consume `buscar_lugares_v2` con filtros combinables de categoría, intención, compañía, perfil y presupuesto máximo, más «Restablecer». ¿Qué plan? usa V2 como pool de «Sorpréndeme» y como respaldo de la búsqueda híbrida. Perfil ofrece las mismas opciones que Inicio (categoría, intención, compañía, perfil y presupuesto máximo), todas opcionales, y guarda slugs en `localStorage` (`queplan-plan-preferences-v2`); también admite un texto libre (máximo 120 caracteres) que solo se envía como `query` a la búsqueda híbrida. `solo`, `familia` y `explorar` no tienen lugares etiquetados al 30 de noviembre: la UI muestra el estado vacío. Con presupuesto activo, el cliente aplica además `matchesBudget` (precio registrado y `precio_max_mxn` dentro del rango) para no mostrar falsos positivos aunque el backend cambie.

Ejemplo de petición: `{"p_publico_objetivo":"residente","p_compania_slug":"pareja","p_intencion_slug":"comer-conversar","p_presupuesto_min":150,"p_presupuesto_max":400,"p_limite":50}`. Con los datos al 29 de noviembre se obtuvieron cinco coincidencias, todas con máximo <= 400. Con máximo 200 solo coincidió Macchinetta Art & Coffee. Son filtros estructurados, no ranking vectorial.

La función es SECURITY INVOKER, con EXECUTE limitado a anon/authenticated y RLS de las tablas de catálogo. La lectura bajo rol anon devolvió seis lugares y seis portadas **en la validación del 29 de noviembre**; al 30 de noviembre el catálogo activo es de 30 lugares. La tabla de embeddings permanece privada.

## Reproducción de base de datos

El 10 de diciembre de 2026 se conciliaron en el repo las ocho migraciones registradas en Supabase FK. Se recuperó del historial remoto el SQL exacto de `20261020010139_crear_esquema_mvp_queplan.sql` y `20261028140341_enable_pg_net_for_image_storage_import.sql`. Se alinearon con el remoto las fechas de `20261020020849_agregar_busqueda_catalogo_y_seguridad_mvp.sql` y `20261129234917_eliminar_lugares_demostracion.sql`, conservando el contenido de ambos archivos. Si otro entorno registró las antiguas fechas locales, compara su historial antes de desplegar.

La migración `20261129234917_eliminar_lugares_demostracion.sql` elimina los tres registros DEMO identificados por UUID y la columna `es_demostracion`, y recrea la RPC sin ese campo. `20261129234928_contrato_catalogo_v2.sql` añade V2 y conserva V1. Ambas constan como aplicadas en Supabase FK.

El esquema base recuperado incluye las nueve tablas y las políticas de propietario de las cuentas. Los 24 lugares de los lotes 1–4 se publicaron aparte con los scripts operativos `supabase/scripts/preparar_catalogo_lote_*`, `completar_datos_lote_*` y `publicar_catalogo_lote_*`. Revisa las guardas de portada, coordenadas, categoría y etiqueta antes de publicar un lote. El repositorio no incluye un seed versionado de las 5 categorías, las etiquetas base ni los 6 lugares iniciales: en una base limpia deben existir antes de ejecutar los lotes.

Las migraciones `20261218120000_restringir_politicas_catalogo_activo.sql` y `20261218120500_asegurar_bucket_imagenes_lugares.sql` limitan las relaciones e imágenes visibles a lugares activos y crean o actualizan el bucket con sus límites de tamaño y tipos. Los objetos ya almacenados en el bucket deben retirarse operativamente si se despublica un lugar.

## Procedencia y colaboración

La base de la consulta SQL y del seed se creó originalmente durante el trabajo asistido del PR #1 y se publicó accidentalmente usando `FranCiscoK18`. Esta rama reimplementa la integración de esos contratos en el frontend actual desde `ANDY-TONDERSON`; no altera la autoría histórica ni reivindica como propios los commits previos. Commits nuevos verificables documentan la integración actual.

## Pruebas

Los tests web de CI instalan y compilan la app, pero **un check verde de PR no valida el catálogo contra Supabase real**: las pantallas se verifican con respuestas simuladas de la RPC y de la Edge Function, y los pasos que consultan Supabase real se omiten cuando no hay secretos (por ejemplo, en PRs de forks) sin usar nunca el proyecto de producción como respaldo. La validación del catálogo real es una prueba manual que exige los secretos de QA (`VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` de un proyecto QA) y una ejecución manual del workflow; sus enlaces y resultados se registran aparte.

Se registra también aparte la compilación nativa Android; la validación detallada del emulador debe distinguir fallos de conectividad de la app de fallos del inspector de accesibilidad WebView.

El smoke de catálogo real comprueba la respuesta V2, datos de ubicación/portada, slugs, el límite presupuestario estricto, estado vacío, restablecimiento y la regresión de navegación del mapa, y está acoplado a nombres y datos concretos del proyecto QA: no es una prueba portable ni se ejecuta en cada PR. Ejecutar CI y revisar resultados antes del merge, sin presentarlos como validación del catálogo real.
