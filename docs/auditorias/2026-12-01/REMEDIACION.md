# Remediación de los hallazgos de seguridad — 1 de diciembre de 2026

Rama `vibe/seguridad-hallazgos-d70fac`, creada desde `main` (`ec4fdec`). Atiende los siete puntos
del informe de análisis de seguridad: seis quedan corregidos en el repositorio y uno (versionar
las políticas de cuentas) sigue abierto porque necesita un insumo que no existe aquí.

## Estado de cada hallazgo

| # | Severidad | Hallazgo | Cambio aplicado |
| --- | --- | --- | --- |
| 1 | Media | Cuota de búsqueda global, no por cliente | `reservar_busqueda_hibrida_cliente` y `public.cuota_busqueda_cliente` en `20261201090000_cuota_busqueda_por_cliente.sql`; la Edge Function envía el hash del cliente y conserva la cuota global como respaldo |
| 2 | Media | Falta la migración base con las políticas RLS de cuentas | **No cerrado.** Se agrega `supabase/scripts/verificar_politicas_cuentas.sql` para auditar RLS, privilegios de `anon` y aislamiento por `auth.uid()`, pero versionar el esquema requiere un `pg_dump --schema-only` autorizado |
| 3 | Baja | Claves publicables hardcodeadas en CI | Los cinco workflows leen `secrets.VITE_SUPABASE_URL` y `secrets.VITE_SUPABASE_PUBLISHABLE_KEY` con la clave publicable como *fallback*; añadidos `permissions: contents: read` y `persist-credentials: false` |
| 4 | Baja | CORS `*` en la Edge Function | Sin comodín: allowlist fija de los orígenes reales (WebView de Android e iOS y servidores de desarrollo) ampliable con `ALLOWED_ORIGINS`, más `Vary: Origin` |
| 5 | Baja | Bucket público sin límites declarados | `20261201091000_endurecer_bucket_imagenes_lugares.sql` fija 5 MB y solo `image/jpeg`, `image/png`, `image/webp`; `verificar_bucket_imagenes.sql` comprueba que ningún cliente pueda escribir |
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
- `reservar_busqueda_hibrida_cliente(p_cliente_hash)` admite **6 solicitudes/minuto y 60/día**
  por cliente y después aplica la cuota global vigente de 30/minuto y 500/día. Un cliente no
  puede agotar el presupuesto del resto, y el techo global sigue protegiendo el costo de
  inferencia.
- Sin dirección pública o con hash inválido, la función degrada a la cuota global histórica.
- La tabla `cuota_busqueda_cliente` tiene RLS activa, sin privilegios para `anon` ni
  `authenticated`, y purga los contadores de días anteriores a ayer en cada reserva.
- Si la RPC nueva aún no está desplegada, `reserve()` solo degrada a la cuota global ante un
  `404` (función inexistente), de modo que el despliegue no corta el servicio. Cualquier otro
  fallo se propaga como `503`: un error transitorio no puede relajar el límite a la baja.

### 2. Políticas RLS de cuentas — pendiente, con verificación versionada

**Este hallazgo no queda cerrado.** Versionar las políticas exige el DDL real y el repositorio
sigue sin el esquema base: `AGENTS.md` lo prohíbe explícitamente («no la inventes») y hacerlo aquí
produciría una migración que no refleja producción. La única vía es un `pg_dump --schema-only`
autorizado del proyecto, seguido de una migración base revisada.

Lo que sí se versiona es una comprobación reproducible:

- Las tablas existen, tienen RLS activa y `anon` no conserva `SELECT`/`INSERT`/`UPDATE`/`DELETE`.
- Hay al menos una política por tabla (RLS sin políticas deja la tabla inaccesible).
- Toda política de esas tablas contiene una comparación con `auth.uid()` en el comando que cubre:
  `USING` para `SELECT`/`UPDATE`/`DELETE`/`ALL` (que además hace de `WITH CHECK` cuando falta) y
  `WITH CHECK` para `INSERT`. Mencionar `auth.uid()` sin compararlo, como en `auth.uid() IS NOT
  NULL`, no cuenta: la comprobación aborta y nombra la política infractora.
- Es una búsqueda textual de comparaciones, no una prueba del alcance real de las filas. Un
  predicado como `USING (usuario_id = auth.uid() OR true)` supera la comprobación y sin embargo
  permite leer o modificar filas ajenas. El aislamiento efectivo se comprueba en el smoke, que
  consulta con dos usuarios autenticados mediante `SET ROLE`; contra el proyecto desplegado hace
  falta una prueba equivalente por rol.

La comprobación recorre `pg_policies`, así que funciona con los nombres de política que ya tenga
producción. Puede lanzarse a mano con `supabase/scripts/verificar_politicas_cuentas.sql`, y el
smoke SQL comprueba los casos de fallo (`RED`) y los correctos (`GREEN`), incluido el aislamiento
real entre dos usuarios autenticados con `SET ROLE`.

Límite explícito: el smoke la ejecuta contra un esquema sintético, no contra producción. Nadie ha
verificado todavía el estado desplegado; eso requiere acceso al proyecto y tu autorización.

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

### 5. Bucket de imágenes

El bucket sigue siendo de lectura pública (el catálogo lo necesita), pero queda acotado a 5 MB y
exactamente a `image/jpeg`, `image/png` e `image/webp`. `verificar_bucket_imagenes.sql` falla si
falta el límite, si la lista de tipos no es exactamente esa o si alguna política de `storage.objects`
permite escribir a un rol de cliente sin acotar `bucket_id` a otro bucket. Los roles se resuelven con
`pg_has_role`, así que también alcanza a quien hereda el rol nombrado en `TO` (por ejemplo un
`storage_writer` concedido a `authenticated`). Nombrar el bucket no basta: `FOR INSERT ... WITH CHECK
(true)` también lo alcanza, y `bucket_id = 'otros' OR true` se rechaza porque la disyunción amplía el
alcance. La comprobación es textual y conservadora: solo acepta una igualdad simple de `bucket_id`,
sin `OR` ni `TRUE`, de modo que una política acotada a varios buckets mediante `OR` también aborta.
No demuestra los privilegios efectivos del proyecto desplegado.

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

1. Aplicar `20261201090000_cuota_busqueda_por_cliente.sql` (depende de
   `20261130023845_busqueda_vectorial_hibrida.sql`, ya desplegada en producción).
2. Aplicar `20261201091000_endurecer_bucket_imagenes_lugares.sql`; es idempotente y tolera
   entornos sin `storage.buckets`.
3. Definir `QUOTA_HASH_SALT` (aleatorio, ≥ 32 caracteres) —y `ALLOWED_ORIGINS` cuando exista dominio
   propio— con `supabase secrets set`. **Después** desplegar `buscar-lugares-hibrido` con
   `supabase functions deploy`: sin el secreto la función responde `503` en vez de escribir cuota,
   y si se desplegara primero dejaría hashes sin sal en `cuota_busqueda_cliente`.
4. Ejecutar `verificar_politicas_cuentas.sql` y `verificar_bucket_imagenes.sql` contra el
   proyecto para dejar evidencia del estado efectivo.
5. Definir los secretos `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en GitHub y rotar
   la clave publicable.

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

- **Esquema base versionado (QP-03/QP-04):** sigue faltando el `pg_dump --schema-only` autorizado
  de las nueve tablas y las políticas de cuentas. La comprobación nueva detecta el problema, no
  lo sustituye.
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
