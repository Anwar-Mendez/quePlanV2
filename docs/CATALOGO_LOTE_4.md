# Catálogo lote 4 — publicación

Tarjeta https://trello.com/c/SyEH87Fn. Selección aprobada por el equipo. Seis candidatos para llegar a 30 activos, más Planetario Ka’Yok’ inactivo por remodelación (31 registros al completar). No cambiar esquema ni UI. Coordenadas, tarifas orientativas y autorización de las siete fotografías confirmadas por el equipo. El planetario se excluye deliberadamente de la publicación: con el contrato V2 tampoco aparece en el catálogo público. No reactivar sin confirmación de reapertura y actualización de aviso, precios y horario.

| Lugar | UUID | MXN estimados | Categoría | Foto |
|---|---|---|---|---|
| Mayan Bowl Cancún | 40a613b4-bc21-4f17-a711-68b965e69a01 | 230 aprox. | naturaleza-aventura | mayan-bowl.webp |
| Casa de la Cultura de Cancún | 40a613b4-bc21-4f17-a711-68b965e69a02 | Gratis o desde 300 (máximo desconocido) | experiencias-creativas | casa-de-la-cultura.jpg |
| Malecón Tajamar | 40a613b4-bc21-4f17-a711-68b965e69a03 | 0–0 | naturaleza-aventura | malecon-tajamar.webp |
| Jardín del Arte | 40a613b4-bc21-4f17-a711-68b965e69a04 | 0–0 | naturaleza-aventura | jardin-del-arte.jpg |
| Taquería Coapeñitos — Nader | 40a613b4-bc21-4f17-a711-68b965e69a05 | 100–200 | restaurantes | coapenitos-nader.jpg |
| Lonchería El Pocito — Centro | 40a613b4-bc21-4f17-a711-68b965e69a06 | 200–300 | restaurantes | el-pocito-centro.jpg |
| Planetario Ka’Yok’ Cancún | 40a613b4-bc21-4f17-a711-68b965e69a07 | 70 antes de reapertura | experiencias-creativas | planetario-kayok.webp |

## Fuentes (consulta 30-nov-2026)
- Mayan Bowl: https://www.findglocal.com/MX/Canc%C3%BAn/139328992590274/Mayan-Bowl-Cancun (promoción, no tarifa garantizada).
- Casa de Cultura: https://sic.gob.mx/ficha.php?disciplina=&table=centro_cultural&table_id=626 (tarifas variables; confirmar funcionamiento independiente del planetario).
- Jardín del Arte: https://rcacancun.gob.mx/3722877-jardin-del-arte/ .
- Coapeñitos: https://www.cancuniairport.com/es/centro-de-cancun/restaurantes/taqueria-coapenitos/ .
- El Pocito Centro: https://es.restaurantguru.com/Loncheria-El-Pocito-Cancun . Presupuestos gastronómicos estimados, confirmar.
- Planetario: https://rcacancun.gob.mx/5338996-reabrira-planetario-kayok-en-diciembre-remodelacion-alcanza-50/ ; https://sic.cultura.gob.mx/ficha.php?disciplina=&table=museo&table_id=1736 .

## Coordenadas confirmadas

| UUID | Latitud | Longitud |
|---|---:|---:|
| 40a613b4-bc21-4f17-a711-68b965e69a01 | 21.14048351864521 | -86.82456396931488 |
| 40a613b4-bc21-4f17-a711-68b965e69a02 | 21.152583686439108 | -86.83349698650693 |
| 40a613b4-bc21-4f17-a711-68b965e69a03 | 21.147100104485883 | -86.81456481534255 |
| 40a613b4-bc21-4f17-a711-68b965e69a04 | 21.143018822263443 | -86.78316319999999 |
| 40a613b4-bc21-4f17-a711-68b965e69a05 | 21.16620070843071 | -86.82407731349308 |
| 40a613b4-bc21-4f17-a711-68b965e69a06 | 21.169837131984394 | -86.8340960865069 |
| 40a613b4-bc21-4f17-a711-68b965e69a07 | 21.153255627243002 | -86.83312017116437 |

## Operación
Ejecutar preparación, completar_datos_lote_4.sql y publicar_catalogo_lote_4.sql. Se enlazan siete portadas y se activan seis lugares; Ka’Yok’ permanece inactivo hasta confirmación de reapertura. Casa de Cultura tiene máximo NULL para no prometer un tope de gasto; se excluye de filtros con presupuesto. Mayan Bowl y planetario tienen precio puntual estimado (no garantía). Verificar 30 activos únicos, coordenadas, portadas, embeddings y cola; 31 registros totales. QA y revisión independiente pendientes de CI.
