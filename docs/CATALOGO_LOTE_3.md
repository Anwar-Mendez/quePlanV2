# Catálogo lote 3 — preparación

Tarjeta: https://trello.com/c/tbbiELpX. Selección aprobada por el equipo, consulta 30-nov-2026. No publicar antes de confirmar coordenadas, precios y fotografías autorizadas. No se cambia esquema, UI, categorías ni etiquetas existentes.

| Lugar | UUID | MXN estimado | Categoría | Foto |
|---|---|---|---|---|
| BattleKart Cancún | 40a613b3-bc21-4f17-a711-68b965e69a01 | 300–450 | naturaleza-aventura | battlekart-cancun.jpg |
| Acuario Interactivo de Cancún | 40a613b3-bc21-4f17-a711-68b965e69a02 | 100–309 | experiencias-creativas | acuario-interactivo.jpg |
| Teatro 8 de Octubre | 40a613b3-bc21-4f17-a711-68b965e69a03 | 0–0 | experiencias-creativas | teatro-8-de-octubre.jpg |
| Parque de la Equidad | 40a613b3-bc21-4f17-a711-68b965e69a04 | 0–0 | naturaleza-aventura | parque-de-la-equidad.jpg |
| Playa del Niño | 40a613b3-bc21-4f17-a711-68b965e69a05 | 0–0 | playas | playa-del-nino.jpg |
| Playa Marlín | 40a613b3-bc21-4f17-a711-68b965e69a06 | 0–0 | playas | playa-marlin.jpg |

## Fuentes y límites
- BattleKart: https://www.battlekart.com/es/cancun ; https://www.autoyas.com/MX/Canc%C3%BAn/574044569125573/BattleKart-Canc%C3%BAn . Rango provisional de una o dos carreras; confirmar tarifa exacta y restricciones. Categoría aventura por aproximación; no forzar etiqueta de intención inexistente.
- Acuario: https://www.interactiveaquariumcancun.com/es/precios-acuario-cancun ; https://www.interactiveaquariumcancun.com/es/mexicanos-y-quintanarroenses . Entrada básica 308.61, redondeada a 309; 198 mexicanos y 100 quintanarroenses, promoción en línea con identificación. Rango general conservador; no confundir residentes con elegibilidad a promoción. Actividades extra excluidas.
- Teatro: https://sic.gob.mx/ficha.php?table=teatro&table_id=179 . Registrar plan de funciones gratuitas, verificar cartelera; no afirmar que todas las funciones son gratis.
- Equidad: https://www.onu-habitat.org/index.php/parque-de-la-equidad ; https://cancun.gob.mx/cancun/noticias/leer/3844 . Elegir tramo y acceso exactos antes de publicar.
- Playas: https://www.turismocancun.mx/el-ni%C3%B1o ; https://www.turismocancun.mx/el-ni%C3%B1o-1-1-1 ; https://cancun.gob.mx/cancun/noticias/leer/3675 . Entrada pública gratuita, extras excluidos.

## Operación
Ejecutar preparar_catalogo_lote_3.sql. Los seis registros nuevos quedan inactivos y sin coordenadas, sin alterar 18 activos previos. Confirmar los seis puntos GPS con el equipo y las tarifas, cargar fotos autorizadas al bucket imagenes-lugares. Completar y versionar datos confirmados antes de ejecutar el script de publicación. Verificar 24 activos únicos, portadas accesibles, coordenadas y embeddings generados por cron, cero trabajos pendientes. QA y revisión independiente obligatorios. No fusionar todavía.
