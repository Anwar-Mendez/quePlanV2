# Catálogo lote 3 — publicación

Tarjeta: https://trello.com/c/tbbiELpX. Selección aprobada por el equipo, consulta 30-nov-2026. Coordenadas y tarifas variables confirmadas por el equipo el 30-nov-2026; fotos aportadas por el equipo, autorización y crédito exactos por confirmar. No se cambia esquema, UI, categorías ni etiquetas existentes.

| Lugar | UUID | MXN estimado | Categoría | Foto |
|---|---|---|---|---|
| BattleKart Cancún | 40a613b3-bc21-4f17-a711-68b965e69a01 | Desde 400, sin máximo confirmado | naturaleza-aventura | battlekart-cancun.jpg |
| Acuario Interactivo de Cancún | 40a613b3-bc21-4f17-a711-68b965e69a02 | 100–309 | experiencias-creativas | acuario-interactivo.webp |
| Teatro 8 de Octubre | 40a613b3-bc21-4f17-a711-68b965e69a03 | Desde 0, variable | experiencias-creativas | teatro-8-de-octubre.jpg |
| Parque de la Equidad | 40a613b3-bc21-4f17-a711-68b965e69a04 | 0–0 | naturaleza-aventura | parque-de-la-equidad.jpg |
| Playa del Niño | 40a613b3-bc21-4f17-a711-68b965e69a05 | 0–0 | playas | playa-del-nino.jpg |
| Playa Marlín | 40a613b3-bc21-4f17-a711-68b965e69a06 | 0–0 | playas | playa-marlin.jpg |

## Fuentes y límites
- BattleKart: https://www.battlekart.com/es/cancun ; https://www.autoyas.com/MX/Canc%C3%BAn/574044569125573/BattleKart-Canc%C3%BAn . Mínimo 400 confirmado por el equipo; máximo desconocido. Categoría aventura por aproximación; no forzar etiqueta de intención inexistente.
- Acuario: https://www.interactiveaquariumcancun.com/es/precios-acuario-cancun ; https://www.interactiveaquariumcancun.com/es/mexicanos-y-quintanarroenses . Entrada básica 308.61, redondeada a 309; 198 mexicanos y 100 quintanarroenses, promoción en línea con identificación. Rango general conservador; no confundir residentes con elegibilidad a promoción. Actividades extra excluidas.
- Teatro: https://sic.gob.mx/ficha.php?table=teatro&table_id=179 . Funciones gratuitas y de pago confirmadas por el equipo; máximo desconocido, consultar cartelera.
- Equidad: https://www.onu-habitat.org/index.php/parque-de-la-equidad ; https://cancun.gob.mx/cancun/noticias/leer/3844 . Punto de referencia confirmado por el equipo.
- Playas: https://www.turismocancun.mx/el-ni%C3%B1o ; https://www.turismocancun.mx/el-ni%C3%B1o-1-1-1 ; https://cancun.gob.mx/cancun/noticias/leer/3675 . Entrada pública gratuita, extras excluidos.

## Coordenadas confirmadas por el equipo

| UUID | Latitud | Longitud |
|---|---:|---:|
| 40a613b3-bc21-4f17-a711-68b965e69a01 | 21.14827022196165 | -86.82198865767128 |
| 40a613b3-bc21-4f17-a711-68b965e69a02 | 21.109656299391542 | -86.76431237116435 |
| 40a613b3-bc21-4f17-a711-68b965e69a03 | 21.169814856085498 | -86.82714188280796 |
| 40a613b3-bc21-4f17-a711-68b965e69a04 | 21.133911419182148 | -86.83310942883563 |
| 40a613b3-bc21-4f17-a711-68b965e69a05 | 21.194138551999227 | -86.80602404232872 |
| 40a613b3-bc21-4f17-a711-68b965e69a06 | 21.10409153483022 | -86.76318718465743 |

## Operación
Ejecutar preparar_catalogo_lote_3.sql, completar_datos_lote_3.sql y publicar_catalogo_lote_3.sql tras cargar fotografías. Los dos máximos desconocidos son NULL deliberadamente: V2 excluye estos lugares de búsquedas con presupuesto para no garantizar un máximo inexistente. Comprobar 24 activos, portadas, coordenadas, embeddings y cola. Revisar autorización y crédito de fotos, CI y aprobación independiente antes del cierre.
