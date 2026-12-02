# Prueba de mapa y GPS en un teléfono Android

Esta guía valida en un dispositivo físico los cambios del PR #69, ya integrados en
`main` (commit de fusión `daa6cc0`, implementación `9ccd46c`). Las pruebas
automatizadas de navegador simulan el puente de Capacitor; **no sustituyen** esta
prueba con el GPS real.

## Antes de empezar

1. Instala el APK en el teléfono (Android 7.0 o superior):

   ```bash
   adb install -r ruta/al/app-release.apk
   ```

   Si Android rechaza la instalación porque la app ya está firmada con otra clave,
   desinstala la copia anterior y vuelve a instalar:

   ```bash
   adb uninstall com.queplan.app
   adb install ruta/al/app-release.apk
   ```

2. Abre **QuéPlan! → Mapa**. No concedas ubicación todavía.
3. Ten a mano **Ajustes → Aplicaciones → QuéPlan! → Permisos → Ubicación** para
   cambiar entre precisa, aproximada y denegada.

## Casos y resultado esperado

| # | Acción | Resultado esperado |
| --- | --- | --- |
| 1 | Abre **Mapa** sin tocar el icono **Ver mi ubicación** (esquina superior derecha del mapa). | Cargan las teselas de OpenStreetMap y los pines. Puedes mover el mapa y cambiar el zoom. No aparece ningún diálogo de permisos. |
| 2 | En Android 12 o superior, concede **ubicación precisa** y toca el icono **Ver mi ubicación**. | Android muestra el diálogo; al aceptar aparecen el punto azul, su círculo de precisión y una línea como `Tu ubicación: 21.xxxxx, -86.xxxxx · Precisión aproximada: N m`. El mapa queda centrado y el zoom permite ver el círculo. |
| 3 | Revoca el permiso y vuelve a conceder **solo ubicación aproximada**. Toca el icono **Ver mi ubicación**. | Se muestra la posición aproximada que devuelve Android y un círculo amplio. El zoom se aleja lo suficiente para que el círculo quepa en pantalla. Volver a tocar el icono reutiliza el permiso sin abrir otro diálogo. |
| 4 | Revoca el permiso de ubicación y toca el icono **Ver mi ubicación**. | Aparece un aviso de permiso denegado y el icono pasa a llamarse **Reintentar ubicación** (etiqueta accesible). El mapa y el catálogo siguen funcionando; puedes elegir una zona manualmente. |
| 5 | Apaga la **ubicación del sistema** (panel rápido) y toca el icono **Ver mi ubicación**. Si Android pide activarla, cancela. | Aparece un aviso para activar la ubicación del dispositivo. No se bloquea la app: puedes volver al mapa, elegir zona y abrir `/test` por URL. Al reactivar la ubicación, **Reintentar ubicación** funciona. |
| 6 | Toca **Playa del Carmen** (u otra zona) sin GPS. | La zona queda seleccionada (`aria-pressed`), el mapa se centra en ella y no se solicita ubicación. |
| 7 | Con una solicitud de GPS en curso (icono deshabilitado y atenuado, etiqueta **Buscando tu ubicación…**), toca otra zona. | La vista se queda en la zona elegida. Si la lectura de GPS llega después, se descarta y no mueve el mapa. |
| 8 | Toca el pin **Cafetería 2D Sugart Av. la Luna** y luego **Ver ficha del comercio**. | La tarjeta y la ficha muestran ese mismo nombre. **Volver** regresa al mapa sin cerrar la app. |
| 9 | Toca otro pin, por ejemplo **Divino Pinto**, y abre su ficha. | La ficha muestra **Divino Pinto**, no la del pin anterior. **Volver** regresa al mapa y puedes seguir interactuando. |
| 10 | Sin permiso de ubicación, abre `/test` por URL. | Se abre `/test`, carga el catálogo y los filtros funcionan. No se solicita GPS automáticamente. |

## Evidencia que conviene guardar

- Modelo del teléfono, versión de Android y tipo de red (Wi-Fi o datos).
- Una captura del mapa con ubicación precisa, otra con aproximada y otra con el
  permiso denegado.
- Capturas de las dos fichas abiertas desde pines distintos.
- Si algo falla: pasos exactos, mensaje visible y, si es posible, `adb logcat`.

Oculta coordenadas personales antes de compartir capturas. Esta tabla queda
**pendiente** hasta que se ejecute en el teléfono; las pruebas de navegador del
repositorio ya pasan en local.
