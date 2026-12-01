# Catálogo de QuéPlan! — contrato V2

Integración actual del catálogo en `main`, hecha con la conexión GitHub `ANDY-TONDERSON`. Conserva navegación, componentes, paleta y estilos de Cristian.

## Preparación

Copiar `.env.example` a `.env` y ejecutar `npm ci`, `npm run typecheck` y `npm run build`.
La clave `sb_secret_*` **nunca** se incluye en Ionic ni en archivos versionados.

## Modelo

La aplicación actual utiliza la RPC `public.buscar_lugares_v2`, que filtra por perfil, categoría, compañía, intención y rango de presupuesto. La RPC anterior se conserva para clientes publicados, pero mantiene su comportamiento histórico.

**Estado al 30 de noviembre de 2026:** el catálogo tiene 30 lugares activos (31 registros; el Planetario Ka’Yok’ permanece inactivo por remodelación). Los 24 lugares de los lotes 1–4 se publicaron con scripts operativos de `supabase/scripts/`; no forman parte de las migraciones ni de un seed automático. La verificación de producción se hizo con la publishable key y devolvió 30 activos. La búsqueda por texto se realiza localmente sobre los primeros 50 resultados del MVP y NO es una búsqueda exhaustiva de un catálogo más grande.

El presupuesto se expresa en MXN enteros **por persona**, como estimación. Si existe máximo solicitado, `precio_max_mxn` debe ser menor o igual al máximo; el mínimo solicitado descarta lugares cuyo máximo esté por debajo del mínimo. Un lugar más barato en su límite inferior puede coincidir. Cualquier filtro presupuestario excluye rangos con alguno de sus extremos desconocido. Sin presupuesto, esos lugares sí aparecen. La aplicación rechaza valores negativos, decimales, fuera de rango e intervalos invertidos; la RPC devuelve cero filas para rangos negativos o invertidos. Se muestran precios estimados, sin calificaciones ni distancias ficticias. El catálogo de producción contiene únicamente lugares reales; no existe la bandera `es_demostracion`. La ubicación de Cancún no representa una lectura GPS.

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

La migración original del PR #1 ya se aplicó a Supabase FK. Se incluye aquí como fuente reproducible, no debe ejecutarse de nuevo sobre la BD en producción sin revisión. La migración incremental `supabase/migrations/20261102000000_eliminar_lugares_demostracion.sql` elimina los tres registros DEMO identificados por UUID y la columna `es_demostracion`, y recrea la función RPC sin dicho campo. Se elimina el seed ficticio para evitar repoblar datos irreales. **Estado de despliegue:** la eliminación ya se aplicó en Supabase FK (historial remoto `20261129234917_eliminar_lugares_demostracion`), y V2 se desplegó como migración aditiva `20261129234928_contrato_catalogo_v2.sql`. La V1 permanece disponible. En otros entornos aplicar las migraciones pendientes en orden antes de desplegar el cliente V2. No repetir las migraciones ya aplicadas. Los identificadores históricos del repositorio y del remoto no coinciden; revisar el historial y reconciliarlo explícitamente antes de usar un db push automático; no reescribir migraciones históricas ni modificar el historial remoto como parte de esta tarea.

Los 24 lugares de los lotes 1–4 se publicaron con `supabase/scripts/preparar_catalogo_lote_*`, `completar_datos_lote_*` y `publicar_catalogo_lote_*`; son scripts operativos, no migraciones. Un `db reset` desde cero no reconstruye las nueve tablas base ni el catálogo: hace falta un volcado de esquema autorizado del entorno. No inventes ese esquema ni publiques lotes sin las guardas de portada, coordenadas, categoría y etiqueta.

## Procedencia y colaboración

La base de la consulta SQL y del seed se creó originalmente durante el trabajo asistido del PR #1 y se publicó accidentalmente usando `FranCiscoK18`. Esta rama reimplementa la integración de esos contratos en el frontend actual desde `ANDY-TONDERSON`; no altera la autoría histórica ni reivindica como propios los commits previos. Commits nuevos verificables documentan la integración actual.

## Pruebas

Los tests web de CI instalan, compilan y verifican el catálogo contra Supabase. Se registra aparte la compilación nativa Android; la validación detallada del emulador debe distinguir fallos de conectividad de la app de fallos del inspector de accesibilidad WebView.

El smoke test comprueba la respuesta real V2, datos de ubicación/portada, slugs, el límite presupuestario estricto, estado vacío, restablecimiento y la regresión de navegación del mapa. Ejecutar CI y revisar resultados antes del merge.
