# APK, AAB y actualizaciones OTA

Documento informativo para el cierre de QuéPlan!. No publica nada en Google Play.

## APK, AAB y firma: lo esencial

| Concepto | Qué es | Dónde se usa |
| --- | --- | --- |
| **APK** | Paquete instalable que contiene código y recursos para un dispositivo. Se puede instalar con `adb` o compartir directamente. | Pruebas en teléfono y distribución fuera de la tienda. |
| **AAB** (*Android App Bundle*) | Formato de publicación que contiene todos los recursos compilados; Google Play genera y firma APKs optimizados por dispositivo. No se instala directamente en un teléfono. | Publicación en Google Play. |
| **Google Play App Signing** | Google custodia la **clave de firma de la app** y firma los APKs finales. El equipo conserva una **clave de subida** para firmar el AAB antes de subirlo. | AAB enviado a Play Console. |

Con Play App Signing hay dos claves:

1. **Clave de subida:** la tienes tú (`.jks` o `.keystore`, RSA de 2048 bits o más).
   Sirve para autenticar tu identidad ante Play. Si se pierde, Google puede
   restablecerla.
2. **Clave de firma de la app:** la custodia Google. Firma los APKs que reciben
   los usuarios. Si la gestionas tú y la pierdes, no podrás actualizar la app.

Para el APK que se instala por `adb` fuera de Play, la firma es la del keystore
local. Para el AAB, la firma local es la clave de subida; Google vuelve a firmar
los APKs distribuidos.

## Flujo de publicación sin publicar

1. Crear la app en Play Console y completar los formularios obligatorios
   (contenido, seguridad de datos, clasificación, política de privacidad).
2. Aceptar Play App Signing al subir el primer AAB. La app queda registrada con
   una clave de firma gestionada por Google y una clave de subida local.
3. Generar el AAB firmado:

   ```bash
   npm run android:release:prepare
   cd android
   ./gradlew --no-daemon bundleRelease
   ```

   Archivo: `android/app/build/outputs/bundle/release/app-release.aab`.

4. Subirlo a **Pruebas internas** (no a producción). Agregar testers y revisar el
   informe previo al lanzamiento.
5. Promover a **Pruebas cerradas/abiertas** solo cuando el equipo lo decida. No
   usar **Iniciar lanzamiento a producción**.
6. Conservar el AAB, su SHA-256, el `versionCode` y el nombre de la clave de
   subida como evidencia.

## ¿QuéPlan! admite actualizaciones OTA?

**No.** El proyecto no incluye un plugin de actualizaciones en vivo, un service
worker ni un cargador de bundles remotos. Capacitor empaqueta `dist/` dentro del
APK/AAB; cambiar HTML, CSS o JavaScript requiere compilar e instalar una nueva
versión (o publicar un AAB nuevo). Lo que sí se actualiza sin recompilar es el
**catálogo de Supabase** y las respuestas del recomendador, porque se consultan
por red en tiempo de ejecución.

Una OTA real requeriría, como mínimo:

- un plugin o servicio de live updates (por ejemplo Appflow o un plugin
  comunitario) integrado en el binario nativo;
- bundles web firmados y un manifiesto con versión y checksum;
- canales y una política de rollback;
- cumplimiento de las políticas de Apple/Google (la actualización no debe cambiar
  la finalidad principal de la app sin revisión);
- pruebas de que el binario nativo sigue siendo compatible con el bundle nuevo.

Nada de eso está configurado en este repositorio. Por tanto, la parte nativa de
una OTA es **conceptual**; la simulación siguiente solo demuestra el contrato de
versión, checksum y rollback.

## Simulación local

```bash
node scripts/ota-simulation.mjs
```

El script crea dos bundles web ficticios en un directorio temporal, publica un
manifiesto con la versión siguiente, verifica el SHA-256, activa la actualización
y vuelve a la versión anterior. No modifica la app ni descarga código remoto.

Salida esperada (las versiones salen de `package.json`):

```text
1. Versión activa: 0.1.0 · sha256 …
2. Manifiesto remoto: 0.1.1 · sha256 …
3. Descarga validada: checksum y versión coinciden.
4. Versión activa: 0.1.1 · rollback disponible a 0.1.0.
5. Rollback verificado: 0.1.0 · bundle anterior intacto.
```

Qué demuestra:

- **Validar la actualización:** comparar el checksum del bundle descargado con el
  manifiesto y comprobar que la versión declarada coincide.
- **Identificar la versión:** leer `current.json` (`version` y `sha256`).
- **Regresar a la anterior:** reactivar el puntero guardado en `previous` y
  verificar de nuevo el checksum.

Qué **no** demuestra: descarga real, cifrado, firma criptográfica, instalación en
el WebView, compatibilidad nativa ni cumplimiento de las tiendas. Eso queda para
una integración OTA real.

## Referencias oficiales

- [Android App Bundle](https://developer.android.com/guide/app-bundle)
- [Firmar tu app](https://developer.android.com/studio/publish/app-signing)
- [Firma de aplicaciones de Play](https://support.google.com/googleplay/android-developer/answer/9842756)
- [Subir un app bundle](https://developer.android.com/studio/publish/upload-bundle)
- [Capacitor: despliegue y actualizaciones](https://capacitorjs.com/docs/v8/guides/deploying-updates)
- [apksigner](https://developer.android.com/tools/apksigner)
