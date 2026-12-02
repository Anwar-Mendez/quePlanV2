# Riesgos pendientes de validación

QuéPlan! · `fecac4a`. Los siguientes registros están sustentados por código. No se asignó severidad. Las comprobaciones pendientes se plantean como revisión de configuración, metadatos o criterios en un entorno aislado.

## QP-01. El centrado por GPS puede comunicar la zona a OpenStreetMap

Al pulsar «Ver mi ubicación», el mapa centra el visor en el GPS con la capa de teselas externas activa. Cuando se descargan teselas nuevas, los índices identifican una zona geográfica. La documentación afirma que el proveedor no recibe la ubicación.

**Traza y evidencia**

- `src/app/pages/map/map.page.tsx:79` — El botón inicia la lectura de ubicación por acción del usuario.
- `src/app/pages/map/map.page.tsx:98` — Entrega la ubicación al componente de mapa.
- `src/app/components/osm-map/osm-map.tsx:147` — Centra y limita el zoom de la vista que usa la capa externa.
- `src/app/components/osm-map/osm-map.tsx:9` — El proveedor externo recibe los índices de tesela cuando la capa pide imágenes.
- `src/app/components/osm-map/osm-map.tsx:64` — La capa externa se agrega al mapa.
- `docs/SEGURIDAD_MOVIL.md:94` — La documentación dice que los proveedores no reciben la ubicación del usuario.
- `scripts/geolocation-smoke.mjs:81` — El smoke intercepta las teselas, por lo que no acredita la transferencia real.

**Qué falta comprobar**

Red, caché, zoom y artefacto distribuido determinan qué teselas llegan al proveedor. No se observó tráfico del producto ni retención de datos por el proveedor.

- Revisión aislada. En un entorno aislado, revisar el contrato del componente con el proveedor sustituido por un doble local y una ubicación ficticia. Comprobar si centrar por GPS altera las solicitudes externas previstas.
- Evidencia del propietario. Revisar el aviso de privacidad de la versión distribuida y el inventario de proveedores y políticas de retención.
- Recomendación. Corregir el aviso y desacoplar el GPS de las solicitudes a terceros con teselas locales o un área deliberadamente menos precisa. Si se mantiene la transferencia, avisar antes de activar esa función.

## QP-02. La búsqueda híbrida comparte toda su cuota entre clientes

Una sola cuota de 30 por minuto y 500 por día UTC cubre todas las solicitudes aceptadas. El código aplica un tope agregado, pero no reserva capacidad por cliente. El impacto posible se limita a la disponibilidad del híbrido; Plan puede recurrir a V2 si responde.

**Traza y evidencia**

- `supabase/config.toml:10` — Configuración versionada de función pública.
- `supabase/functions/buscar-lugares-hibrido/index.ts:124` — Reserva capacidad antes de inferencia y devuelve 429 si no hay cuota.
- `supabase/migrations/20261130023845_busqueda_vectorial_hibrida.sql:29` — La clave admite una sola fila, compartida por todos.
- `supabase/migrations/20261130023845_busqueda_vectorial_hibrida.sql:45` — Aplica topes de minuto y día sobre la misma fila.
- `src/app/services/plan-recommendations.service.ts:100` — Plan solicita también V2 para disponer de respaldo.
- `.github/workflows/catalog-ci.yml:76` — CI ejecuta un smoke de la función configurada.

**Qué falta comprobar**

No se verificaron enrutamiento o límites por consumidor en el gateway ni la disponibilidad real para otros clientes.

- Revisión aislada. Verificar la política de reparto con consumidores ficticios y un contador aislado cuando exista una maqueta del backend.
- Evidencia del propietario. Revisar la configuración del gateway y métricas agregadas de 429 y uso, con atribución por fuente si está disponible.
- Recomendación. Aplicar un límite por consumidor antes de reservar cuota global. Mantener el tope global, el respaldo V2 y métricas de saturación. Sacar los smokes de PR del proyecto de la app.

## QP-03. La visibilidad del catálogo retirado depende de políticas fuera del repositorio

Mapa y Detalle leen la tabla mediante REST. V2 filtra las filas activas, pero ese filtro no cubre accesos directos ni objetos de Storage. La documentación histórica sí registra RLS para lugares activos y acceso público a metadatos de imágenes.

**Traza y evidencia**

- `supabase/migrations/20261020000000_agregar_busqueda_catalogo_y_seguridad_mvp.sql:85` — Conceden lectura de tablas públicas del catálogo.
- `src/app/services/places.service.ts:53` — Mapa lee lugares por Data API sin predicado activo en el cliente.
- `src/app/services/places.service.ts:78` — La ficha directa selecciona por ID.
- `supabase/migrations/20261129234928_contrato_catalogo_v2.sql:55` — La RPC limita su propia consulta a lugares activos.
- `src/app/services/catalog.service.ts:53` — Construye URL pública para el objeto de Storage.
- `docs/auditoria.md:57` — La revisión histórica constató RLS activa en lugares y lectura pública de metadatos de imágenes.

**Qué falta comprobar**

No consta el DDL base ni la configuración efectiva actual de Data API y Storage. Tampoco consta si despublicar exige retirar la imagen pública.

- Revisión aislada. Revisar en un esquema aislado la política esperada para filas activas, inactivas y relaciones usando registros sintéticos.
- Evidencia del propietario. Contrastar historial de despliegue, políticas de filas, configuración del bucket y reglas de retirada de imágenes con el propietario.
- Recomendación. Versionar los permisos y políticas efectivas. Definir qué se retira del catálogo, Storage y las cachés cuando se despublica un lugar.

## QP-04. Aislamiento por propietario de perfiles y favoritos sin DDL versionado

Las tablas tienen concesiones al rol authenticated y las migraciones activan RLS, preservando las políticas existentes. El QA comprueba activación, pero la prueba versionada no demuestra aislamiento entre propietarios.

**Traza y evidencia**

- `supabase/migrations/20261020000000_agregar_busqueda_catalogo_y_seguridad_mvp.sql:89` — Concede operaciones en perfiles a authenticated.
- `supabase/migrations/20261020000000_agregar_busqueda_catalogo_y_seguridad_mvp.sql:90` — Concede operaciones en favoritos a authenticated.
- `supabase/migrations/20261130210000_endurecer_backend.sql:8` — Preserva políticas existentes.
- `supabase/migrations/20261130210000_endurecer_backend.sql:10` — Habilita RLS para perfiles; la siguiente línea la habilita para favoritos.
- `supabase/scripts/verificar_endurecimiento.sql:7` — El QA comprueba aplicación de RLS.
- `docs/auditoria.md:66` — La auditoría anterior declara políticas por propietario en el entorno revisado.

**Qué falta comprobar**

Faltan el DDL de propietario y el inventario actual de políticas por operación y rol. No se comprobó exposición de cuentas.

- Revisión aislada. Tras versionar el DDL, verificar con dos identidades sintéticas el acceso a datos propios y la denegación cruzada para cada operación.
- Evidencia del propietario. Pedir al propietario una exportación saneada del esquema, políticas y ACL sin datos personales ni secretos.
- Recomendación. Incluir el esquema base y políticas de propietario en migraciones. Hacer que CI compruebe aislamiento por operación y no solo activación de RLS.

## QP-05. La autenticación del worker consulta la base antes de rechazar un token desconocido

Si el encabezado cumple el formato, el worker ejecuta la consulta de reclamación antes de saber si el token existe. La inferencia queda detrás de una reclamación válida. El efecto sobre recursos compartidos depende de los límites de entrada y capacidad del proveedor.

**Traza y evidencia**

- `supabase/config.toml:16` — La configuración versionada desactiva verificación JWT de entrada.
- `supabase/functions/generar-embedding-lugar/index.ts:54` — Rechaza formatos inválidos localmente.
- `supabase/functions/generar-embedding-lugar/index.ts:58` — Consulta la base mediante RPC para verificar y reclamar.
- `supabase/migrations/20261130030101_sincronizacion_embeddings.sql:108` — Exige hash coincidente, estado pendiente y vigencia.
- `supabase/functions/generar-embedding-lugar/index.ts:62` — Rechaza si no se reclamó trabajo.
- `supabase/functions/generar-embedding-lugar/index.ts:80` — La inferencia ocurre después de validar el trabajo.

**Qué falta comprobar**

No se verificaron filtros del gateway, límite de concurrencia ni impacto de las reclamaciones rechazadas.

- Revisión aislada. Revisar el orden de controles en un doble local de la RPC para asegurar que rechazos de admisión no lleguen a la base.
- Evidencia del propietario. Pedir confirmación de la procedencia del cron, límites de entrada del worker y conteos agregados de rechazos.
- Recomendación. Restringir la entrada al despachador legítimo o aplicar un presupuesto de admisión antes de tocar la base. Conservar token de un uso, caducidad y control de revisión.

## QP-06. La preparación Android puede conservar una excepción de HTTP preexistente

El script de preparación agrega el bloqueo de tráfico en claro solo cuando no encuentra el atributo. Un valor previo permisivo se conserva. El repositorio no incluye el manifiesto Android final.

**Traza y evidencia**

- `scripts/configure-android-location.mjs:20` — Comprueba si ya existe la declaración.
- `scripts/configure-android-location.mjs:25` — Escribe la versión procesada sin una verificación final de valor.
- `.github/workflows/android-catalog-ci.yml:48` — El pipeline visible genera un artefacto de prueba, no certifica el de distribución.

**Qué falta comprobar**

Faltan el manifiesto fusionado, la política de seguridad de red y el artefacto Android de distribución.

- Revisión aislada. Comprobar declarativamente que el manifiesto fusionado del artefacto QA prohíbe tráfico en claro salvo excepciones documentadas.
- Evidencia del propietario. Inspeccionar el manifiesto y los recursos del artefacto firmado publicado.
- Recomendación. Hacer que CI falle si el manifiesto fusionado de release habilita HTTP en contra de la política, y verificar el artefacto final.
