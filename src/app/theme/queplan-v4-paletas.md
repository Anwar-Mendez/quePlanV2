# QuePlan! · Paletas de color V4

Fuente: archivo de Figma *QuePlan! · Exploración local · UI móvil (copia)*, página **03 · MVP Semestre · Solo pantallas**.
Valores extraídos directamente de los rellenos, trazos y textos de las 6 pantallas de cada sección (393 × 852).

| Sección | Pantallas |
|---|---|
| **QuePlan! · V4 — Caribe nocturno** (oscuro) | 01 Explorar · 02 ¿Qué plan? · 03 Recomendaciones · 04 Detalle del lugar · 05 Sorpréndeme · 06 Mapa de Cancún |
| **QuePlan! · V4 CLARO — blanco + verde salvia** (claro) | Las mismas 6 pantallas, versión clara |

---

## 1. V4 — Caribe nocturno (oscuro)

> Azul profundo · turquesa · verde · naranja.

### Fondos y superficies

| Token | Hex | Uso |
|---|---|---|
| `bg-app` | `#071F33` | Fondo de todas las pantallas |
| `surface-base` | `#092D45` | Tab bar, footers fijos, botón de favorito, fondo del mapa, tabs inactivos |
| `surface-card` | `#10354C` | Tarjetas de lugar, tarjetas de recomendación, choice/intent cards, hero, aviso de GPS |
| `surface-raised` | `#143D54` | Chips inactivos, tag de ciudad, resumen del plan, bloque de presupuesto, tab activo, botón secundario |
| `surface-input` | `#FFFFFF` | Barra de búsqueda |
| `overlay-tint` | `#092D45` al 35 % | Capa sobre la ilustración del hero |

### Bordes

| Token | Hex | Uso |
|---|---|---|
| `border-default` | `#295269` | Bordes de chips, tarjetas y cards; dividers del footer |
| `border-selected` | `#24C6D6` | Choice card seleccionada (ej. *Pareja*) |
| `border-highlight` | `#FFAE51` | Intent card destacada (*Comer y conversar*) |

### Texto

| Token | Hex | Uso |
|---|---|---|
| `text-primary` | `#F5FCFE` | Títulos, cuerpo principal, labels de chips inactivos, barra de estado |
| `text-secondary` | `#B9D4DB` | Descripciones, subtítulos, metadatos, tabs inactivos |
| `text-accent` | `#24C6D6` | Links (*Ver todos*, *Ver ficha*), tab activo, segunda línea del título, labels destacados |
| `text-accent-light` | `#63E2E8` | Palabra resaltada en hero (*Cancún*), etiquetas sobre ilustración |
| `text-on-accent` | `#071F33` | Texto sobre botones, chips activos, badges y marcadores de ranking |
| `text-input` | `#092D45` | Placeholder de la búsqueda (sobre blanco) |
| `text-success-link` | `#29CD91` | Link *Ver lugar →* en recomendaciones |

### Iconos

| Token | Hex | Uso |
|---|---|---|
| `icon-default` | `#B9D4DB` | Iconos de tabs inactivos y cards |
| `icon-active` | `#24C6D6` | Iconos activos / destacados |

---

## 2. V4 CLARO — blanco + verde salvia

> Tarjetas suaves y navegación clara; se conservan ilustraciones, acentos y botones de la versión oscura.

### Fondos y superficies

| Token | Hex | Uso |
|---|---|---|
| `bg-app` | `#FFFFFF` | Fondo de todas las pantallas, tab bar, footers, barra de búsqueda, favorito |
| `surface-card` | `#EFF7F4` | Tarjetas de lugar y recomendación, choice/intent cards, resumen del plan, aviso de GPS |
| `surface-sage` | `#DCEFE9` | Chips inactivos, tag de ciudad, bloque de presupuesto, tab activo, botón secundario, choice card seleccionada |
| `surface-hero` | `#10354C` | Fondo de los heros ilustrados (se mantiene oscuro) |
| `surface-map` | `#092D45` | Fondo del mapa ilustrado (se mantiene oscuro) |
| `overlay-tint` | `#092D45` al 35 % | Capa sobre la ilustración del hero |

### Bordes

| Token | Hex | Uso |
|---|---|---|
| `border-default` | `#CDDFD9` | Bordes de chips, tarjetas y cards |
| `border-input` | `#D9E5EB` | Borde de la barra de búsqueda |
| `border-divider` | `#295269` | Línea superior del tab bar / footers |
| `border-selected` | `#24C6D6` | Choice card seleccionada |
| `border-highlight` | `#FFAE51` | Intent card destacada |

### Texto

| Token | Hex | Uso |
|---|---|---|
| `text-heading` | `#092D45` | Títulos de pantalla y de sección, barra de estado, placeholder de búsqueda |
| `text-primary` | `#153B3A` | Nombres de lugares, labels de chips, cuerpo dentro de tarjetas |
| `text-secondary` | `#52716F` | Metadatos y descripciones en tarjetas, tabs inactivos |
| `text-muted` | `#526C78` | Subtítulos y textos de ayuda bajo los títulos |
| `text-accent` | `#08747C` | Links *Ver ficha*, tab activo, labels destacados (*Por qué encaja*, *Presupuesto estimado*) |
| `text-link-blue` | `#076E93` | *Ver todos ›*, segunda línea del título (*tienes hoy?*) |
| `text-success-link` | `#0B7956` | Link *Ver lugar →* en recomendaciones |
| `text-on-accent` | `#071F33` | Texto sobre botones, chips activos, badges y rankings |
| `text-on-dark` | `#F5FCFE` | Textos sobre hero y mapa oscuros |
| `text-accent-light` | `#63E2E8` | Palabra resaltada en hero, etiquetas sobre ilustración |

### Iconos y sistema

| Token | Hex | Uso |
|---|---|---|
| `icon-default` | `#52716F` | Iconos de tabs inactivos y cards |
| `icon-active` | `#08747C` | Iconos activos / destacados |
| `gesture-bar` | `#24443D` | Indicador de gestos de Android |

---

## 3. Acentos de marca (compartidos por ambas versiones)

| Token | Hex | Uso |
|---|---|---|
| `brand-green` | `#29CD91` | Botones primarios (*Descubrir mi plan*, *Cómo llegar*, *Ver el lugar*), badge de categoría, ranking 2 y 3 |
| `brand-turquoise` | `#24C6D6` | Chips seleccionados, filtro activo del mapa, marcador de zona |
| `brand-orange` | `#FFAE51` | Ranking 1, marcador *Centro*, borde de intent card destacada |
| `brand-coral` | `#F76D51` | Etiqueta de categoría en Detalle del lugar |
| `brand-yellow` | `#FFD46D` | Soles y acentos cálidos en ilustraciones |

---

## 4. Ilustraciones (idénticas en ambas versiones)

Las ilustraciones vectoriales (costa, cafetería, cofre sorpresa, parque, mapa) usan la misma paleta en las dos secciones.

**Degradados**

| Nombre | Valores |
|---|---|
| Cielo al atardecer | `#07547C` 0 % → `#0A83B1` 56 % → `#FFAB5D` 100 % |
| Mar | `#169FB2` 0 % → `#043D63` 100 % |
| Agua clara | `#0E719D` 0 % → `#23C3CB` 100 % |
| Brillo del sol | `#FFDA72` 0 % → `#FFAD51` (0 % opacidad) 100 % |

**Sólidos principales**

| Familia | Hex |
|---|---|
| Azules profundos | `#10334D` `#0E344C` `#033148` `#07567E` `#093B61` `#095F88` `#124A70` `#09547D` `#045A7D` `#047A9B` `#0C688C` `#03435C` `#08445B` |
| Verdes / vegetación | `#6AB88C` `#157C56` `#08714D` `#087B6A` `#0D8C85` `#067A78` `#096E78` `#A6D6BB` `#123A43` |
| Trazos de hojas | `#073B46` `#064C45` `#075D52` `#05535A` `#075C55` `#063A47` `#05393E` `#053F48` `#044249` `#033D48` `#2DD9A4` `#B0F2D5` `#EDF8DE` |
| Amarillos / naranjas | `#FFD46D` `#FFE092` `#FFA844` `#FFB84E` `#FFAE50` `#FFBD55` `#FFB34C` `#FFB755` `#FFB657` `#FFDE78` `#FEBA61` `#FFF0BC` `#ED965C` `#EF9861` `#E67A3D` `#D17A35` |
| Arena / madera | `#AE6346` `#B36F4C` `#C87649` `#C87849` `#F3B978` `#FFE0AE` |
| Trazos cálidos | `#EBCB98` `#FFCCA0` `#FFC969` `#FFCA6B` `#FFD17B` `#FFD57B` `#F8D278` `#F8D49F` `#FFE19F` `#F9DEAC` `#FAF3D6` |

> Nota: varios vectores internos de las ilustraciones tienen relleno `#000000` (45 capas); forman parte de los grupos ilustrativos, no de la interfaz.

---

## 5. Equivalencias oscuro → claro

| Rol | Caribe nocturno | V4 CLARO |
|---|---|---|
| Fondo de pantalla | `#071F33` | `#FFFFFF` |
| Tarjeta | `#10354C` | `#EFF7F4` |
| Chip / superficie elevada | `#143D54` | `#DCEFE9` |
| Tab bar / footer | `#092D45` | `#FFFFFF` |
| Borde | `#295269` | `#CDDFD9` |
| Texto principal | `#F5FCFE` | `#153B3A` (en tarjetas) / `#092D45` (títulos) |
| Texto secundario | `#B9D4DB` | `#52716F` / `#526C78` |
| Acento de texto / tab activo | `#24C6D6` | `#08747C` |
| Link *Ver lugar →* | `#29CD91` | `#0B7956` |
| Botón primario | `#29CD91` | `#29CD91` |
| Chip seleccionado | `#24C6D6` | `#24C6D6` |
