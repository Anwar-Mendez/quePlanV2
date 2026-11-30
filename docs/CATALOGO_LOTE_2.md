# Catálogo lote 2 — preparación (#13)

https://trello.com/c/EoQ8Xpcf. Selección de seis propuestas del equipo, consultadas el 29 de noviembre de 2026. No se añaden sustitutos. Los cinco locales gastronómicos y un parque amplían el catálogo. Rango estimado editorial de consumo por persona a partir de menús de entrega, no tarifa garantizada en local. Mixao: rango estimado 100–200 MXN por persona confirmado por el integrante del equipo; no es una tarifa garantizada. Parque: acceso gratuito sin transporte ni consumo. Categorías y etiquetas existentes; no cambia el esquema ni la UI.

| Lugar | UUID | Coordenadas confirmadas por el equipo | MXN estimado | Categoría | Foto prevista |
|---|---|---|---|---|---|
| Bromelia Cancún | 40a613b2-bc21-4f17-a711-68b965e69a01 | 21.121325533198576, -86.84394284417817 | 250–400 | cafeterias | bromelia.webp |
| 18CEROSEIS | 40a613b2-bc21-4f17-a711-68b965e69a02 | 21.15689019357104, -86.84182458465745 | 180–350 | cafeterias | 18ceroseis.webp |
| Alynea | 40a613b2-bc21-4f17-a711-68b965e69a03 | 21.161641477562682, -86.80820608465743 | 100–400 | cafeterias | alynea.webp |
| Mixao banderillas coreanas | 40a613b2-bc21-4f17-a711-68b965e69a04 | 21.138773806864897, -86.84386687116437 | 100–200 | restaurantes | mixao.webp |
| RAI Udon Cancún | 40a613b2-bc21-4f17-a711-68b965e69a05 | 21.120688758274092, -86.84447768465743 | 250–600 | restaurantes | rai-udon.webp |
| Parque Cancún | 40a613b2-bc21-4f17-a711-68b965e69a06 | 21.11859141021354, -86.83110439125699 | 0–0 | naturaleza-aventura | parque-cancun.webp |

## Fuentes
- Bromelia Cancún: https://www.rappi.com.mx/restaurantes/1930021945-bromelia-restaurante ; https://thefoodiecancun.com/2026/09/13/bromelia-cancun-mucho-mas-que-un-lugar-bonito-para-desayunar/ ; https://bromeliamenu.com/
- 18CEROSEIS: https://www.ubereats.com/mx/store/18ceroseis/54Qoz4xqVRKFdtg_Hyv66Q ; https://linktr.ee/18ceroseiscancun
- Alynea: https://marinapuertocancun.com/products/alynea ; https://www.rappi.com.mx/restaurantes/1930226157-alynea ; https://guava.failover.uber.com/mx-en/store/alynea-cancun/mRfZ8-0qXoyQQZRyit-RRQ
- Mixao banderillas coreanas: https://www.findglocal.com/MX/Canc%C3%BAn/155887-7/genre/1802051720039034/Servicio%2Bde%2Bcomida%2Ba%2Bdomicilio
- RAI Udon Cancún: https://www.restaurants10.com/MX/Canc%C3%BAn/977422318795305/RAI-Udon-Canc%C3%BAn ; https://apple-maps-app-clip.failover.ubereats.com/mx/store/rai-huayacan/jekHxGGrWdqhgXIObLWF6A
- Parque Cancún: https://www.parquecancun.org/preguntas-fecuentes/ ; https://www.parquecancun.org/acceso/registro.php ; https://maps.app.goo.gl/uExW52DVziF1A6gA9

## Pendientes antes de activar
- Coordenadas de los seis lugares, sucursales y dirección/presupuesto de Mixao recibidos del integrante del equipo y registrados mediante `completar_datos_lote_2.sql`; consulta posterior confirma seis ubicaciones y rangos. Mixao tiene establecimiento físico. No se verificaron los pines de manera independiente.
- Subir 6 fotos propias o autorizadas al bucket imagenes-lugares, documentar autoría y licencia; nombres sugeridos arriba, formatos reales pueden variar. Las páginas de referencia no conceden automáticamente permiso para reutilizar fotos.
- Ejecutar publicación transaccional después de completar los datos; verificar 18 activos distintos, 18 coordenadas, portadas HTTP 200 y 18 embeddings generados por cron. Adaptar smoke de presupuesto vacío a un caso estable: cafeterías con presupuesto 0 (ninguna gratuita), no suponer máximo 50 para siempre.
- Mantener 6 registros inactivos hasta cumplir lo anterior. No exponer datos incompletos. No se han probado nuevos embeddings mientras estén inactivos.
