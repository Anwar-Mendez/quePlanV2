# Catálogo lote 1 — publicación (tarjeta #6)

https://trello.com/c/hrWgH4zu — Fuentes consultadas 29 de noviembre de 2026. Selección editorial: ampliar oferta con ocio gratuito, naturaleza y cultura. Coordenadas de referencia, no GPS de entrada. Precio estimado de acceso por persona, no incluye consumo ni transporte. Museo: fuente cultural de enero 2026 indica $100 general, guía de noviembre cita $105/210 del INAH; confirmar directamente en taquilla antes de visitar. Categoría experiencias-creativas provisional para cultura/visitas educativas, sin modificar taxonomía del MVP. Slugs únicos de importación en este documento; lugares usa UUID y no tiene campo slug.

| Lugar / slug | UUID | Latitud, longitud | Acceso MXN | Categoría / intención | Archivo en Storage |
|---|---|---|---|---|---|
| Playa Delfines / playa-delfines | 40a613b1-bc21-4f17-a711-68b965e69a01 | 21.062, -86.7786 | 0–0 | playas / relajarse | playa-delfines.jpg |
| Playa Langosta / playa-langosta | 40a613b1-bc21-4f17-a711-68b965e69a02 | 21.1451, -86.7817 | 0–0 | playas / relajarse | playa-langosta.webp |
| Parque Ecológico Estatal Kabah / parque-kabah | 40a613b1-bc21-4f17-a711-68b965e69a03 | 21.1447, -86.8391 | 0–0 | naturaleza-aventura / relajarse | parque-kabah.jpg |
| Parque de las Palapas / parque-palapas | 40a613b1-bc21-4f17-a711-68b965e69a04 | 21.16120735, -86.82760105 | 0–0 | experiencias-creativas / relajarse | palapas.jpg |
| Museo Maya de Cancún / museo-maya | 40a613b1-bc21-4f17-a711-68b965e69a05 | 21.073851, -86.777146 | 105–210 | experiencias-creativas / crear-aprender | museo-maya.jpg |
| Zona arqueológica El Rey / zona-el-rey | 40a613b1-bc21-4f17-a711-68b965e69a06 | 21.061142, -86.781475 | 80–145 | experiencias-creativas / crear-aprender | zona-elrey.jpg |

## Fuentes y créditos de portadas

Descargar la fotografía original de la página de Commons y conservar licencia y atribución (incluir crédito visible junto a la foto o enlace de créditos accesible desde la aplicación antes de publicar). Se recibieron seis imágenes cargadas por el equipo. Los nombres, MIME y existencia se verificaron; los créditos de Commons de abajo son las fuentes propuestas, no una certificación de que los bytes subidos correspondan a esos originales. Confirmar procedencia, licencia y modificaciones antes de distribuir las fotografías públicamente. No atribuir respaldo del autor. Si se modifica la imagen, indicar modificación y respetar ShareAlike. Las fotos son históricas, no garantizan condiciones actuales.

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
- Destino: imagenes-lugares/palapas.jpg

### Museo Maya de Cancún
- Fuentes: https://www.inah.gob.mx/museos/museo-maya-de-cancun ; https://sic.gob.mx/ficha.php?table=museo&table_id=1595 ; https://lodeaqui.mx/guias/museo-maya-cancun-san-miguelito-el-rey
- Foto: https://commons.wikimedia.org/wiki/File:Museo_Maya_de_Cancun.jpg
- Autor: D-Stanley; CC BY 2.0 (https://creativecommons.org/licenses/by/2.0/).
- Destino: imagenes-lugares/museo-maya.jpg

### Zona arqueológica El Rey
- Fuentes: https://lugares.inah.gob.mx/es/node/5781 ; https://lodeaqui.mx/guias/museo-maya-cancun-san-miguelito-el-rey
- Foto: https://commons.wikimedia.org/wiki/File:El_Rey_archaeological_site.jpg
- Autor: In Vitrio; CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).
- Destino: imagenes-lugares/zona-elrey.jpg

## Operación y evidencia

El 29 de noviembre de 2026 se verificaron los seis objetos de Storage, se enlazaron por UUID y se activaron con supabase/scripts/publicar_catalogo_lote_1.sql. El script es transaccional e idempotente y no activa el lote si faltan datos o existe un conflicto de portadas. La activación encola los embeddings para cron. Consulta V2 devuelve 12 activos distintos con coordenadas y portada. Las pruebas de presupuesto se mantienen con filtros explícitos; una consulta sin categoría con máximo 50 ya puede devolver lugares gratuitos, lo cual es correcto. Se añadió prueba de playas gratuitas y comprobación HTTP de seis portadas. Precios de acceso orientativos, confirmar en taquilla. Pendiente confirmar procedencia exacta de los archivos proporcionados y créditos visibles donde se muestren, sin adjudicar autorías no verificadas. La ficha remota todavía no renderiza las fotos; este lote verifica el contrato de Storage, no rediseña la ficha.
