# Catálogo lote 1 — preparación (tarjeta #6)

https://trello.com/c/hrWgH4zu — Fuentes consultadas 29 de noviembre de 2026. Selección editorial: ampliar oferta con ocio gratuito, naturaleza y cultura. Coordenadas de referencia, no GPS de entrada. Precio estimado de acceso por persona, no incluye consumo ni transporte. Museo: fuente cultural de enero 2026 indica $100 general, guía de noviembre cita $105/210 del INAH; confirmar directamente en taquilla antes de activar. Categoría experiencias-creativas provisional para cultura/visitas educativas, sin modificar taxonomía del MVP. Slugs únicos de importación en este documento; lugares usa UUID y no tiene campo slug.

| Lugar / slug | UUID | Latitud, longitud | Acceso MXN | Categoría / intención | Archivo esperado |
|---|---|---|---|---|---|
| Playa Delfines / playa-delfines | 40a613b1-bc21-4f17-a711-68b965e69a01 | 21.062, -86.7786 | 0–0 | playas / relajarse | playa-delfines.jpg |
| Playa Langosta / playa-langosta | 40a613b1-bc21-4f17-a711-68b965e69a02 | 21.1451, -86.7817 | 0–0 | playas / relajarse | playa-langosta.jpg |
| Parque Ecológico Estatal Kabah / parque-kabah | 40a613b1-bc21-4f17-a711-68b965e69a03 | 21.1447, -86.8391 | 0–0 | naturaleza-aventura / relajarse | parque-kabah.jpg |
| Parque de las Palapas / parque-palapas | 40a613b1-bc21-4f17-a711-68b965e69a04 | 21.16120735, -86.82760105 | 0–0 | experiencias-creativas / relajarse | parque-palapas.jpg |
| Museo Maya de Cancún / museo-maya | 40a613b1-bc21-4f17-a711-68b965e69a05 | 21.073851, -86.777146 | 105–210 | experiencias-creativas / crear-aprender | museo-maya.jpg |
| Zona arqueológica El Rey / zona-el-rey | 40a613b1-bc21-4f17-a711-68b965e69a06 | 21.061142, -86.781475 | 80–145 | experiencias-creativas / crear-aprender | zona-el-rey.jpg |

## Fuentes y créditos de portadas

Descargar la fotografía original de la página de Commons y conservar licencia y atribución (incluir crédito visible junto a la foto o enlace de créditos accesible desde la aplicación antes de publicar). No se ha cargado ningún archivo a Storage; no usar enlaces falsos ni atribuir respaldo del autor. Si se modifica la imagen, indicar modificación y respetar ShareAlike. Las fotos son históricas, no garantizan condiciones actuales.

### Playa Delfines
- Fuentes: https://www.turismocancun.mx/el-ni%C3%B1o-1-1-1-1 ; https://playasdecancun.com/datos-abiertos/
- Foto: https://commons.wikimedia.org/wiki/File:Playa_Delfines_-_panoramio.jpg
- Autor: jc_castaneda; CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/).
- Destino: imagenes-lugares/playa-delfines.jpg

### Playa Langosta
- Fuentes: https://playasdecancun.com/datos-abiertos/ ; https://www.aztecaquintanaroo.com/turismo/pasas-la-semana-santa-2026-en-cancun-estas-son-todas-las-entradas-gratuitas-a-las/
- Foto: https://commons.wikimedia.org/wiki/File:Playa_Langosta-Canc%C3%BAn.jpg
- Autor: Monki ENP; CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
- Destino: imagenes-lugares/playa-langosta.jpg

### Parque Ecológico Estatal Kabah
- Fuentes: https://mapcarta.com/es/W249647858 ; https://www.cancuncityguide.com/es/areas/parque-kabah
- Foto: https://commons.wikimedia.org/wiki/File:Parquekabah01.JPG
- Autor: Mauro I. Barea G.; CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/).
- Destino: imagenes-lugares/parque-kabah.jpg

### Parque de las Palapas
- Fuentes: https://lodeaqui.mx/guias/parque-palapas-cancun-comida-agenda-como-llegar ; https://safetravelcancun.com/blog/free-things-to-do-in-cancun/
- Foto: https://commons.wikimedia.org/wiki/File:Parque_de_las_Palapas_1.jpg
- Autor: City Foodsters; CC BY 2.0 (https://creativecommons.org/licenses/by/2.0/).
- Destino: imagenes-lugares/parque-palapas.jpg

### Museo Maya de Cancún
- Fuentes: https://www.inah.gob.mx/museos/museo-maya-de-cancun ; https://sic.gob.mx/ficha.php?table=museo&table_id=1595 ; https://lodeaqui.mx/guias/museo-maya-cancun-san-miguelito-el-rey
- Foto: https://commons.wikimedia.org/wiki/File:Museo_Maya_de_Cancun.jpg
- Autor: D-Stanley; CC BY 2.0 (https://creativecommons.org/licenses/by/2.0/).
- Destino: imagenes-lugares/museo-maya.jpg

### Zona arqueológica El Rey
- Fuentes: https://lugares.inah.gob.mx/es/node/5781 ; https://lodeaqui.mx/guias/museo-maya-cancun-san-miguelito-el-rey
- Foto: https://commons.wikimedia.org/wiki/File:El_Rey_archaeological_site.jpg
- Autor: In Vitrio; CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).
- Destino: imagenes-lugares/zona-el-rey.jpg

## Operación y pendientes

Se preparan seis filas **inactivas** con categorías y etiquetas; no se ofrecen al público ni se generan embeddings hasta su activación. Subir las seis imágenes a Storage usando el Dashboard, validar créditos visibles, tarifas y enlaces; ejecutar un script de publicación revisado que compruebe objetos existentes y vincule las portadas. Ajustar smoke tests del catálogo/híbrido: las nuevas opciones gratuitas invalidan expectativas históricas de máximo 50 vacío y máximo 200 un único lugar; no activar hasta adaptar tests y revisar presupuesto por persona. Después activar filas, comprobar 12 activos, 12 portadas, 12 embeddings válidos por cron y consultas sin duplicados. No se modifican pantallas ni tests en este commit de preparación.
