# Remediación de los hallazgos de seguridad — 1 de diciembre de 2026

Rama `vibe/seguridad-hallazgos-d70fac`, creada desde `main` (`ec4fdec`). Atiende los siete puntos
del informe de seguridad. La revisión del 10 de diciembre recuperó las migraciones originales
del historial de producción y volvió a comprobar la configuración de RLS.

## Estado de cada hallazgo

| # | Severidad | Hallazgo | Cambio aplicado |
| --- | --- | --- | --- |
| 1 | Media | Cuota de búsqueda global, no por cliente | `20261201090000_cuota_busqueda_por_cliente.sql` añade el contador por cliente. `20261210195743_asegurar_reserva_atomica_cuotas.sql` hace atómica la reserva de ambas cuotas y preserva las ventanas más recientes |
| 2 | Media | Falta la migración base con las políticas RLS de cuentas | `20261020010139_crear_esquema_mvp_queplan.sql` recupera el DDL original, incluidas las seis políticas vigentes. El verificador acepta la subconsulta escalar usada en producción |
| 3 | Baja | Claves publicables hardcodeadas en CI | Los cinco workflows leen `secrets.VITE_SUPABASE_URL` y `secrets.VITE_SUPABASE_PUBLISHABLE_KEY` con la clave publicable como *fallback*; añadidos `permissions: contents: read` y `persist-credentials: false` |
| 4 | Baja | CORS `*` en la Edge Function | Sin comodín: allowlist fija de los orígenes reales (WebView de Android e iOS y servidores de desarrollo) ampliable con `ALLOWED_ORIGINS`, más `Vary: Origin` |
| 5 | Baja | Bucket público sin límites declarados | `20261201091000_endurecer_bucket_imagenes_lugares.sql` fija 5 MB y solo `image/jpeg`, `image/png`, `image/webp`. El verificador comprueba la configuración y los predicados de escritura de clientes por operación |
| 6 | Informativa | Dependencias sin auditoría en CI | `overrides` de `tar` a `^8.1.2` (cierra los dos avisos altos de `@capacitor/cli`) y `npm audit --audit-level=high` sobre el árbol completo en los workflows de catálogo y de dependencias |
| 7 | Informativa | No se usa `@supabase/supabase-js` | Sin cambio de dependencias; se documenta la decisión y el criterio para migrar cuando exista registro |

## Detalle

### 1. Cuota por cliente

La Edge Function publica sigue sin exigir identidad (`verify_jwt = false`), así que la cuota se
liga a un **hash SHA-256 salado del grupo de red del solicitante**, no a la IP.

- `clientAddress()` recorre `x-forwarded-for` de derecha a izquierda y toma la primera dirección
  pública: el proxy añade su salto al final, así que una entrada inyectada por el cliente a la
  izquierda no sirve para elegir cuota. Se descartan rangos privados, loopback, CGNAT y enlaces
  locales (`isPublicGroup`), y `cf-connecting-ip` solo actúa como respaldo. `x-real-ip` se ignora
  a propósito porque es una cabecera clásicamente suplantable.
- `addressGroup()` normaliza IPv4 tal cual y agrupa IPv6 por prefijo /64 con grupos normalizados,
  de modo que rotar el sufijo o el relleno con ceros no multiplica cuotas. La IP nunca se
  persiste; `QUOTA_HASH_SALT` (secreto de la función) evita que el hash sea reversible por
  diccionario, y si falta la función responde `503` en vez de escribir filas sin sal.
- `reservar_busqueda_hibrida_cliente(p_cliente_hash)` aplica **6 solicitudes/minuto y 60/día**
  por cliente y un techo global de 30/minuto y 500/día. La reserva conjunta comprueba primero el
  techo global. Si se agota, la tabla de clientes queda intacta. Si se agota el límite del
  cliente, la subtransacción revierte la reserva global. Una solicitud atrasada conserva las
  ventanas más recientes de ambos contadores.
- La RPC `reservar_busqueda_hibrida_con_reintento` conserva la reserva atómica y, ante negativa,
  informa la espera hasta la ventana más tardía de los límites agotados. El HTTP 429 devuelve ese
  valor en `Retry-After`. La cola offline conserva la solicitud y no consume un intento de transporte,
  dentro del TTL original de 24 h.
- Sin dirección pública o con hash inválido, la función degrada a la cuota global histórica.
- La tabla `cuota_busqueda_cliente` tiene RLS activa, sin privilegios para `anon` ni
  `authenticated`, y purga los contadores de días anteriores a ayer en cada reserva conjunta concedida.
- Si la RPC nueva aún no está desplegada, `reserve()` solo degrada a la cuota global ante un
  `404` (función inexistente), de modo que el despliegue no corta el servicio. Cualquier otro
  fallo se propaga como `503`: un error transitorio no puede relajar el límite a la baja.

### 2. Políticas RLS de cuentas

El SQL de la migración base se recuperó de `supabase_migrations.schema_migrations`. Sus seis
políticas de cuentas coinciden con el catálogo de producción. Las concesiones a `authenticated`
están en `20261020020849_agregar_busqueda_catalogo_y_seguridad_mvp.sql`.

`supabase/scripts/verificar_politicas_cuentas.sql` comprueba la configuración:

- Las tablas existen, tienen RLS activa y `anon` no conserva `SELECT`/`INSERT`/`UPDATE`/`DELETE`.
- Hay al menos una política por tabla (RLS sin políticas deja la tabla inaccesible).
- El predicado completo compara por igualdad la columna de propietario (`perfiles.id` o
  `favoritos.usuario_id`) con `auth.uid()` o `(SELECT auth.uid())`. Se revisan `USING` y
  `WITH CHECK` según la operación. La comprobación rechaza disyunciones, desigualdades y
  comparaciones con otras columnas, e identifica la política que requiere revisión.

El verificador pasó en una transacción de solo lectura sobre producción. La prueba con dos usuarios
autenticados usa `SET ROLE` y comprueba únicamente las lecturas de `perfiles` con políticas
sintéticas. Validar el acceso efectivo de `favoritos` y las políticas recuperadas requiere pruebas
por rol adicionales.

### 3. Claves en CI

```yaml
VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL || 'https://trwzekuhympmhtqejwui.supabase.co' }}
VITE_SUPABASE_PUBLISHABLE_KEY: ${{ secrets.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_...' }}
```

Mientras los secretos no existan, CI conserva el comportamiento anterior; en cuanto se definan,
rotar la clave no requiere un commit. Además los workflows reducen autoridad (`permissions:
contents: read`) y no dejan el token de checkout en `.git/config`.

El smoke híbrido real deja de ejecutarse en cada PR y se reserva a `workflow_dispatch`, porque
cada ejecución consume cuota de inferencia del proyecto público.

### 4. CORS

Ya no existe comodín. La función solo devuelve `Access-Control-Allow-Origin` para una lista
explícita y siempre añade `Vary: Origin`:

- `capacitor://localhost` y `https://localhost` (WebView de iOS y Android),
- `http://localhost` y `http://localhost:5173` / `http://127.0.0.1:5173` (desarrollo),
- `http://localhost:4173` / `http://127.0.0.1:4173` (Preview, que usan los smokes de CI).

`ALLOWED_ORIGINS` (lista separada por comas) **amplía** esa lista; no la sustituye. Un origen
ajeno no recibe la cabecera y el navegador bloquea la lectura. Las peticiones sin `Origin`
(servidor, Postman, `hybrid-smoke`) no pasan por CORS y siguen funcionando.

Al publicar el sitio web habrá que agregar su dominio a `ALLOWED_ORIGINS`; hasta entonces una
página alojada en un dominio desconocido no podrá consumir el endpoint, que es el comportamiento
correcto para un endpoint público sin comodín.

Las pruebas de Vite desde otro dispositivo en la misma red local también requieren autorizar el
origen exacto temporal en `ALLOWED_ORIGINS` del proyecto de desarrollo/QA. De otro modo, el
preflight se bloquea y la cola puede agotar los reintentos de transporte. Se documenta el
[procedimiento de configuración y comprobación](../../../README.md#pruebas-web-desde-otro-dispositivo-lan),
incluida la alternativa de loopback o compilación nativa. No se amplía la allowlist en código
ni se modifica ningún secreto remoto.

### 5. Bucket de imágenes

El bucket conserva la lectura pública y limita las cargas a 5 MB, con `image/jpeg`, `image/png` e
`image/webp` como tipos admitidos. `verificar_bucket_imagenes.sql` comprueba esos ajustes y el
texto de las políticas de escritura de `storage.objects`. Resuelve la herencia de roles con
`pg_has_role` y exige una igualdad positiva completa de `bucket_id` con otro bucket. Comprueba
`USING` y `WITH CHECK` por separado y aplica el respaldo de `USING` cuando PostgreSQL lo usa para
evaluar la fila nueva. El script rechaza las negaciones, disyunciones y cláusulas de alcance
indeterminado. Los privilegios efectivos del proyecto requieren una comprobación por rol.

### 6. `npm audit`

El lockfile arrastraba dos avisos altos de `tar` (`<= 8.0.1`) a través de `@capacitor/cli`, que
declara `tar: ^7.5.3`. `npm audit fix` no podía corregirlo sin `--force`, y esa opción degrada
`@capacitor/cli` a `2.5.0`. La última versión publicada (`9.0.0`) mantiene la misma dependencia,
así que no existe arreglo aguas arriba dentro del stack fijado.

Se corrigió la causa con un `overrides` acotado en `package.json`:

```json
"overrides": {
  "tar": "^8.1.2"
}
```

El lockfile cambia únicamente `tar` (7.5.21 → 8.1.2) y retira sus dependencias huérfanas
(`@isaacs/fs-minipass`, `chownr`, `minizlib`, `yallist`); ninguna otra versión se mueve.
`@capacitor/cli` 8.6.3 solo usa el *named export* `extract` de `tar` en `util/template.js` y
`util/spm.js`, con la firma `extract({ file, cwd })`, que se conserva en la versión 8. Se
comprobó con el CLI real: `npx cap --version` responde `8.6.3` y `extractTemplate` descomprime
una plantilla con `tar` 8.1.2.

Con eso, CI ejecuta `npm audit --audit-level=high` sobre el árbol completo (incluidas
`devDependencies`) y pasa con `0 vulnerabilities`.

### 7. SDK de Supabase

El acceso sigue siendo `fetch` directo a PostgREST y a las Edge Functions. Es deliberado: no hay
sesión, el cliente solo necesitaría la clave publicable y el SDK añadiría superficie y peso al
bundle. Cuando entre el registro se reevaluará junto con el traslado de la cuota a `auth.uid()`.

## Despliegue

1. Confirmar el proyecto, contrastar el historial local con el remoto y generar el respaldo
   `pg_dump --schema-only`. Verificar que existan la RPC global y el bucket `imagenes-lugares`.
2. Aplicar las migraciones pendientes en orden, con aprobación individual de cada escritura.
   `20261201090000` crea la cuota por cliente, `20261201091000` configura el bucket existente y
   `20261210195743` actualiza ambas RPC de cuota y `20261210211500` añade la RPC que informa
   el tiempo de recuperación de la cuota. Completar la secuencia antes del deploy.
3. Definir `QUOTA_HASH_SALT` (aleatorio, ≥ 32 caracteres) y `ALLOWED_ORIGINS` si se necesita un
   dominio adicional. Después desplegar `buscar-lugares-hibrido` con `verify_jwt = false`.
   Una sal ausente o en blanco provoca `503` antes de reservar cuota. La longitud y la aleatoriedad
   se comprueban al generar el secreto para el despliegue.
4. Ejecutar `verificar_politicas_cuentas.sql` y `verificar_bucket_imagenes.sql` sobre el proyecto
   para comprobar la configuración. Confirmar tamaño, tipos y privilegios de cuota en el catálogo.
5. Definir `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en GitHub con aprobación. Si se
   decide sustituir la clave publicable, coordinar primero los respaldos de CI y los clientes publicados.

Ninguna migración se ejecutó contra un proyecto remoto desde este entorno.

## Verificación ejecutada

- `node scripts/backend-smoke.mjs`: sintaxis TypeScript de ambas Edge Functions válida.
- `node --experimental-strip-types --test scripts/hybrid-quota-smoke.mjs`: 9 pruebas sobre la
  Edge Function con `Deno` simulado:
  - IPv4 se usa tal cual y los valores que no son direcciones se descartan;
  - IPv6 se agrupa por /64 y los grupos se normalizan (`2001:0DB8:0001:0002` y
    `2001:db8:1:2::1` resuelven al mismo cliente, igual que rotar el sufijo);
  - los rangos privados, loopback, CGNAT y enlace local no identifican a un cliente;
  - una entrada inyectada a la izquierda de `x-forwarded-for` se ignora y `cf-connecting-ip`
    suplantado tampoco se impone al salto real;
  - sin dirección pública se degrada a la cuota global;
  - CORS autoriza los orígenes conocidos, amplía con `ALLOWED_ORIGINS`, no devuelve `*` y no
    autoriza orígenes ajenos.
  La primera ejecución falló (`RED`) porque el relleno con ceros generaba hashes distintos para
  la misma red; la normalización de grupos se añadió para cerrarlo (`GREEN`).
- `node --test scripts/seguridad-sql-smoke.mjs`: 10 pruebas sobre PostgreSQL 17 embebido
  (`@electric-sql/pglite`) con el esquema mínimo y el rol de servicio:
  - la cuota corta en 6 en el séptimo intento y no bloquea a otro cliente;
  - sin cliente o con hash inválido se degrada a la cuota global;
  - se purgan los contadores anteriores a ayer;
  - `anon` y `authenticated` no ejecutan la reserva ni leen la tabla; `service_role`, sí;
  - la verificación de cuentas acepta el aislamiento por propietario y rechaza una política
    `USING (true)` y una tabla con RLS deshabilitada;
  - la verificación del bucket rechaza un bucket sin límite, acepta la migración y rechaza una
    política de escritura pública.
- `npm run typecheck` y `npm run build`: sin cambios en el frontend; se ejecutan igualmente.
- `npm audit --audit-level=high` sobre el árbol completo: `found 0 vulnerabilities` (antes: 2 altas
  por `tar`).
- `rm -rf node_modules && npm ci && npm ls tar`: instalación reproducible con
  `tar@8.1.2 overridden`.
- `npx cap --version` (8.6.3) y `extractTemplate` del propio CLI descomprimiendo una plantilla
  real con `tar` 8.1.2: OK.

No se probó la Edge Function desplegada ni se compiló Android/iOS en este entorno.

## Pendientes fuera de este alcance

- **Respaldo de producción:** el historial recuperado conserva el SQL original. Antes de aplicar
  migraciones pendientes, genera un `pg_dump --schema-only` autorizado del estado actual.
- **Cuota por identidad:** al existir registro, la cuota debe moverse a `auth.uid()` con la IP
  como respaldo, y `verify_jwt` pasa a `true`.
- **CORS definitivo:** fijar `ALLOWED_ORIGINS` cuando se publique el dominio web.
- **QP-01 (mapa y GPS):** el centrado por GPS provoca peticiones de teselas a OpenStreetMap.
  Requiere decisión de producto y cambios de frontend, que no son de esta tarea.
- **QP-05 (worker):** el formato del token ya se valida antes de consultar la base; queda el
  costo de una consulta por token bien formado y desconocido.
- **QP-06 (Android):** `configure-android-location.mjs` declara `usesCleartextTraffic="false"`.
  CI ahora falla si el manifiesto fusionado lo habilita **o si no lo encuentra** tras
  `assembleDebug`; ya no hay salida por advertencia.
