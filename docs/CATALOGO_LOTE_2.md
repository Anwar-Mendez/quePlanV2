# Catálogo lote 2 — publicación (#13)

https://trello.com/c/EoQ8Xpcf. Selección de seis propuestas del equipo, consultadas el 29 de noviembre de 2026. No se añaden sustitutos. Los cinco locales gastronómicos y un parque amplían el catálogo. Rango estimado editorial de consumo por persona a partir de menús de entrega, no tarifa garantizada en local. Mixao: rango estimado 100–200 MXN por persona confirmado por el integrante del equipo; no es una tarifa garantizada. Parque: acceso gratuito sin transporte ni consumo. Categorías y etiquetas existentes; no cambia el esquema ni la UI.

| Lugar | UUID | Coordenadas confirmadas por el equipo | MXN estimado | Categoría | Foto en Storage |
|---|---|---|---|---|---|
| Bromelia Cancún | 40a613b2-bc21-4f17-a711-68b965e69a01 | 21.121325533198576, -86.84394284417817 | 250–400 | cafeterias | bromelia-cancun.jpg |
| 18CEROSEIS | 40a613b2-bc21-4f17-a711-68b965e69a02 | 21.15689019357104, -86.84182458465745 | 180–350 | cafeterias | 18ceroseis.jpeg |
| Alynea | 40a613b2-bc21-4f17-a711-68b965e69a03 | 21.161641477562682, -86.80820608465743 | 100–400 | cafeterias | alynea.jpg |
| Mixao banderillas coreanas | 40a613b2-bc21-4f17-a711-68b965e69a04 | 21.138773806864897, -86.84386687116437 | 100–200 | restaurantes | mixao-banderillas.jpg |
| RAI Udon Cancún | 40a613b2-bc21-4f17-a711-68b965e69a05 | 21.120688758274092, -86.84447768465743 | 250–600 | restaurantes | rai-udon.jpg |
| Parque Cancún | 40a613b2-bc21-4f17-a711-68b965e69a06 | 21.11859141021354, -86.83110439125699 | 0–0 | naturaleza-aventura | parque-cancun.png |

## Fuentes
- Bromelia Cancún: https://www.rappi.com.mx/restaurantes/1930021945-bromelia-restaurante ; https://thefoodiecancun.com/2026/09/13/bromelia-cancun-mucho-mas-que-un-lugar-bonito-para-desayunar/ ; https://bromeliamenu.com/
- 18CEROSEIS: https://www.ubereats.com/mx/store/18ceroseis/54Qoz4xqVRKFdtg_Hyv66Q ; https://linktr.ee/18ceroseiscancun
- Alynea: https://marinapuertocancun.com/products/alynea ; https://www.rappi.com.mx/restaurantes/1930226157-alynea ; https://guava.failover.uber.com/mx-en/store/alynea-cancun/mRfZ8-0qXoyQQZRyit-RRQ
- Mixao banderillas coreanas: https://www.findglocal.com/MX/Canc%C3%BAn/155887-7/genre/1802051720039034/Servicio%2Bde%2Bcomida%2Ba%2Bdomicilio
- RAI Udon Cancún: https://www.restaurants10.com/MX/Canc%C3%BAn/977422318795305/RAI-Udon-Canc%C3%BAn ; https://apple-maps-app-clip.failover.ubereats.com/mx/store/rai-huayacan/jekHxGGrWdqhgXIObLWF6A
- Parque Cancún: https://www.parquecancun.org/preguntas-fecuentes/ ; https://www.parquecancun.org/acceso/registro.php ; https://maps.app.goo.gl/uExW52DVziF1A6gA9

## Publicación y QA

Coordenadas y sucursales proporcionadas por el equipo, no verificadas independientemente. Mixao tiene establecimiento físico y presupuesto orientativo 100–200 MXN. Ejecutar preparar_catalogo_lote_2.sql, completar_datos_lote_2.sql y, después de subir los seis archivos, publicar_catalogo_lote_2.sql. Este último comprueba ubicaciones, presupuestos, categorías, etiquetas y objetos Storage antes de activar, sin duplicar portadas. La activación dispara cron para generar embeddings. Pruebas ampliadas a 18 lugares, portadas de ambos lotes, Mixao hasta 200 MXN y Parque Cancún gratuito. Las pruebas web y Android se ejecutan en CI. Las fotografías fueron aportadas por el equipo: queda confirmar autorización y crédito exacto; no se certifica licencia a partir de la existencia del archivo. No se modifican pantallas.
