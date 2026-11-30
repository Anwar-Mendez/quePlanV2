# Validación de mapa y GPS en Android · Entregable 4

[Tarjeta de Trello](https://trello.com/c/d6UYWBzU)

## Versión para la prueba

- [APK de depuración](https://github.com/ANDY-TONDERSON/quePlan/actions/runs/46434288262/artifacts/15385872836) generada por el [PR #39](https://github.com/ANDY-TONDERSON/quePlan/pull/39). El código de `f4ac11b` coincide con el de `main` en `0b40ec4`.
- Paquete `com.queplan.app`, versión `1.0` (código `1`), Android 7.0 o superior (API 24).
- SHA-256 de `app-debug.apk`: `c36ed08506cf8eeb0e1f907421dc99ea6d1d7d828426b09bcb98cc9490e55278`.

## Evidencia del 30 de noviembre de 2026

| Comprobación | Resultado |
| --- | --- |
| Compilación local y APK | `npm run build` completó. Los 11 archivos de la compilación web coinciden con los de la APK descargada. El paquete registra `GeolocationPlugin` y declara permisos de red y ubicación en primer plano. |
| Mapa y fichas en Chrome con pantalla táctil emulada | Cargaron las teselas de OpenStreetMap y 24 lugares con coordenadas. Dos pines, Cafetería 2D Sugart Av. la Luna y Divino Pinto, abrieron sus fichas con el mismo ID y respuesta HTTP 200. Se verificó el regreso al mapa. No hubo solicitudes de GPS ni excepciones JavaScript. |
| GPS en Chrome con puente de Capacitor simulado | Pasaron permiso concedido, denegado, tiempo de espera agotado y servicio de ubicación desactivado. En todos los casos se pudo consultar el catálogo y elegir otra zona del mapa. |
| Android físico | Pendiente. ADB no detectó un teléfono durante la revisión. |

## Prueba en teléfono Android

Descomprimir el artefacto e instalar `app-debug.apk`. Si se usa ADB, conectar un solo teléfono, aceptar la depuración USB y ejecutar desde la carpeta de la APK:

```bash
adb devices
adb install -r app-debug.apk
adb shell am start -W -n com.queplan.app/.MainActivity
```

Si el teléfono tiene una instalación firmada con otra clave, usar otro dispositivo de pruebas o una APK con la misma firma para conservar los datos de la instalación existente.

| Caso | Resultado esperado | Resultado en dispositivo |
| --- | --- | --- |
| Abrir y explorar el mapa antes de pedir ubicación | Las teselas de OpenStreetMap y los pines se cargan. Funciona desplazar el mapa y cambiar el zoom. No aparece un diálogo de permisos. | Pendiente |
| Conceder ubicación aproximada desde **Mapa → Catálogo y ubicación** | La solicitud finaliza, muestra coordenadas coherentes con la zona de prueba y una precisión estimada. La pantalla sigue respondiendo. | Pendiente |
| Denegar el permiso después de revocarlo en los ajustes de la app | Se muestra el aviso. **Buscar lugares** devuelve resultados y **Elegir zona en el mapa** permite centrar otra zona. | Pendiente |
| Desactivar la ubicación del sistema y volver a solicitarla | Si Android pide activarla, cancelar. El aviso ofrece una salida y se puede volver al mapa y al catálogo. | Pendiente |
| Abrir dos fichas desde sus pines y volver al mapa | El nombre de cada ficha coincide con el pin seleccionado. Se puede volver al mapa sin bloqueos ni cierres inesperados. | Pendiente |

Registrar modelo, versión de Android, red utilizada y resultado por caso. Guardar capturas del mapa, las dos fichas y los estados del GPS permitido y denegado. Si se comparte una captura con coordenadas personales, ocultarlas primero. Si aparece un bloqueo o cierre, incluir los pasos de reproducción y el error de la app en la evidencia.
