# Validación del pin y la ficha del lugar

[Tarjeta E3 en Trello](https://trello.com/c/y0J204ks) · [Implementación en el PR #22](https://github.com/ANDY-TONDERSON/quePlan/pull/22)

Se verificó `main` en `cf39837` con Chrome en vista móvil y la API real de Supabase el 29 de noviembre de 2026 (Cancún). El mapa recibió seis lugares con coordenadas. Al tocar dos pines distintos y pulsar «Ver ficha del comercio», la URL y la respuesta HTTP 200 de la ficha conservaron el ID del pin. El nombre de la ficha coincidió con el lugar seleccionado.

| Lugar | ID confirmado |
| --- | --- |
| Cafetería 2D Sugart Av. la Luna | `3ff82ded-f3fa-4175-990f-a6703274b53a` |
| Divino Pinto - Art & Wine Experiences | `9752337e-9228-4793-bb4e-1490110a5418` |

El recorrido comenzó en Cancún y funcionó con la ubicación del navegador configurada para denegar solicitudes. El mapa no solicitó GPS y no se registraron errores de JavaScript. Un UUID sin registro y un ID inválido mostraron «Lugar no encontrado».

También pasaron `npm run typecheck`, `npm run build` y `scripts/place-detail-smoke.mjs`. Esta última prueba simula las respuestas de la API y verifica por separado la ficha remota, la ficha local y el estado sin lugar.

## Prueba pendiente en Android físico

1. Descargar y descomprimir la [APK de depuración de GitHub Actions](https://github.com/ANDY-TONDERSON/quePlan/actions/runs/46326218994/artifacts/15335634046). Fue compilada para el [PR #26](https://github.com/ANDY-TONDERSON/quePlan/pull/26) y el código de ese PR coincide con el contenido de `main` en `cf39837`.
2. Instalar la APK en un teléfono Android y abrir la app con la ubicación del sistema desactivada. En **Mapa**, comprobar que se muestra Cancún y que se cargan los pines del catálogo.
3. Seleccionar dos comercios distintos. En ambos casos, verificar que la ficha muestre el nombre y dirección del comercio seleccionado y que se pueda volver al mapa.
4. Registrar modelo, versión de Android y resultado de cada caso. Adjuntar capturas de ambos pines y sus fichas a la tarjeta.
