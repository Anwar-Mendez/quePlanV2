# QuePlan! — Paleta de colores (Design Tokens)

> Fuente: Figma · archivo "QuePlan! · Exploración local · UI móvil (copia)"
> Página: `02 · Ionic Hybrid / Responsive` (node 5:2) · fileKey `2DKmGHUVU9oqqrw36t43Qk`
> Extraído: 2026-10-19
> Stack objetivo: Ionic + Capacitor (Light / Dark)

## 0. Instrucciones para el agente

- Usa **solo** los 8 tokens semánticos de la sección 1 para UI. No inventes colores nuevos.
- Cada token tiene un valor **light** y otro **dark**. En código, referéncialos por nombre (`--qp-primary`, etc.), nunca por hex directo.
- El color de texto sobre `primary` **cambia por tema** (ver sección 2): blanco en light, `bg` oscuro en dark.
- Los colores de la sección 5 (ilustración) son **solo para ilustraciones/placeholders de imagen**, nunca para UI.
- En Figma existen como variables: colecciones `QuePlan / Light` y `QuePlan / Dark`, nombres `color/<token>`.

---

## 1. Tokens semánticos (núcleo)

| Token     | Light     | Dark      | Rol / uso |
|-----------|-----------|-----------|-----------|
| `primary` | `#087F5B` | `#39CFA2` | Marca. Botón primario, chip seleccionado, tab activo, iconos y links de acción, logo "queplan." |
| `bg`      | `#F7FAF8` | `#0C1715` | Fondo de pantalla (ion-content), fondo de searchbar |
| `surface` | `#FFFFFF` | `#152722` | Tarjetas (ion-card), header, tab bar, footer, sidebar, badges |
| `text`    | `#182923` | `#F4FBF8` | Texto principal: títulos, nombres de lugares |
| `muted`   | `#64776E` | `#B1C8BE` | Texto secundario, placeholders, iconos y labels de tabs inactivos, distancias |
| `border`  | `#DEEAE3` | `#2A4138` | Bordes de cards/searchbar, divisores |
| `soft`    | `#E8F6EF` | `#20483B` | Fondo tonal: botón secundario, chip no seleccionado, estado "Ubicación activa", item activo del sidebar, avatar |
| `orange`  | `#F4A346` | `#F7B763` | Acento: estrellas de rating (★). Solo decorativo/iconos |

### RGB

| Token     | Light RGB        | Dark RGB         |
|-----------|------------------|------------------|
| primary   | 8, 127, 91       | 57, 207, 162     |
| bg        | 247, 250, 248    | 12, 23, 21       |
| surface   | 255, 255, 255    | 21, 39, 34       |
| text      | 24, 41, 35       | 244, 251, 248    |
| muted     | 100, 119, 110    | 177, 200, 190    |
| border    | 222, 234, 227    | 42, 65, 56       |
| soft      | 232, 246, 239    | 32, 72, 59       |
| orange    | 244, 163, 70     | 247, 183, 99     |

---

## 2. Colores "on" (texto/icono sobre un fondo)

| Fondo     | Light: texto encima | Dark: texto encima |
|-----------|---------------------|--------------------|
| primary   | `#FFFFFF`           | `#0C1715` (= bg dark) |
| soft      | `primary` `#087F5B` | `primary` `#39CFA2` |
| surface   | `text` / `muted`    | `text` / `muted`   |
| bg        | `text` / `muted`    | `text` / `muted`   |
| orange    | `text` `#182923`    | `bg` `#0C1715`     |

---

## 3. Mapeo a componentes (tal como está en Figma)

| Componente / estado | Fondo | Texto / icono | Borde | Radio |
|---|---|---|---|---|
| ion-button primary (expand block) | primary | on-primary | — | 12 |
| ion-button secondary / outline ("Llamar") | soft | primary | — | 12 |
| ion-button camera-upload | soft | primary | — | 12 |
| ion-button favorite (circular) | surface | primary (icono heart) | — | 21 (círculo) |
| ion-chip selected | primary | on-primary | — | 12 (17 en pantallas) |
| ion-chip default | soft | primary | — | 12 (17 en pantallas) |
| ion-searchbar | bg | muted (placeholder + icono) | border | 13 |
| Botón ubicación dentro del searchbar | soft | primary | — | 11 |
| Estado "Ubicación activa" | soft | primary | — | 18 |
| ion-card | surface | text (título) / muted (subtítulo) | border | 17 |
| ion-card compacta | surface | text / muted | — | 13 |
| ion-tab-bar | surface | — | divisor superior: border | — |
| ion-tab-button activo | — | primary + indicador primary (3px) | — | 2 |
| ion-tab-button inactivo | — | muted | — | — |
| ion-badge (carrusel "1 de 8") | surface | text | — | 15 |
| ion-item reseña | surface | text (nombre) / muted (cuerpo) / orange (★) | border | 13 |
| Avatar de usuario | soft | primary (inicial) | — | círculo |
| ion-fab "Añadir foto" | soft | primary; círculo de icono surface | `#8FCFB7` ⚠️ | 14 |
| ion-split-pane (sidebar tablet) | surface | muted; activo: primary sobre soft | — | 12 |
| Panel de cuenta (sidebar) | bg | text / muted | — | 12 |
| Home indicator (safe area) | text | — | — | 2 |

⚠️ `#8FCFB7` es un valor suelto (borde del ion-fab) que no es token. Sugerencia: reemplazarlo por `primary` al ~40 % de opacidad o por `border`.

---

## 4. Contraste (WCAG 2.1)

| Combinación | Light | Dark |
|---|---|---|
| on-primary sobre primary | 5.00 ✅ AA | 9.24 ✅ AAA |
| primary sobre soft | 4.49 ⚠️ (justo debajo de AA para texto pequeño; OK ≥ 18px o bold ≥ 14px) | 5.18 ✅ AA |
| text sobre bg | 14.48 ✅ AAA | 17.41 ✅ AAA |
| muted sobre surface | 4.77 ✅ AA | 8.83 ✅ AAA |
| muted sobre bg | 4.54 ✅ AA | — |
| primary sobre surface | — | 7.90 ✅ AAA |
| orange sobre blanco | 2.06 ❌ (no usar para texto; solo iconos/estrellas) | — |

---

## 5. Paleta de ilustración (NO usar en UI)

Usada en los placeholders `ion-img / editable editorial artwork`. Tres variantes por tarjeta:

| Variante | Fondo / ventana | Luz / maceta | Arquitectura lejana / terraza | Fachada / sombra / mesa |
|---|---|---|---|---|
| Cálida (café) | `#F0D4AD` | `#FFF0C7` | `#CB9260` | `#8D6047` |
| Fría (mirador/mar) | `#C4DEE6` | `#F8E0B7` | `#699EAA` | `#286C7A` |
| Verde (jardín) | `#B8DBD2` | `#FDE2AA` | `#6EA892` | `#2C725F` |

Placeholders de tablet: `#F5DFC1` / `#916044` / `#D5A374` (cálida), `#D4E9EC` / `#357780` / `#8ABFC1` (fría), `#E1EBD9` / `#4E7563` / `#A8BEA0` (verde).

---

## 6. JSON (formato Design Tokens)

```json
{
  "color": {
    "primary": { "light": "#087F5B", "dark": "#39CFA2" },
    "on-primary": { "light": "#FFFFFF", "dark": "#0C1715" },
    "bg":      { "light": "#F7FAF8", "dark": "#0C1715" },
    "surface": { "light": "#FFFFFF", "dark": "#152722" },
    "text":    { "light": "#182923", "dark": "#F4FBF8" },
    "muted":   { "light": "#64776E", "dark": "#B1C8BE" },
    "border":  { "light": "#DEEAE3", "dark": "#2A4138" },
    "soft":    { "light": "#E8F6EF", "dark": "#20483B" },
    "orange":  { "light": "#F4A346", "dark": "#F7B763" }
  },
  "illustration": {
    "warm":  ["#F0D4AD", "#FFF0C7", "#CB9260", "#8D6047"],
    "cool":  ["#C4DEE6", "#F8E0B7", "#699EAA", "#286C7A"],
    "green": ["#B8DBD2", "#FDE2AA", "#6EA892", "#2C725F"]
  },
  "radius": { "button": 12, "chip": 17, "card": 17, "cardCompact": 13, "searchbar": 13, "badge": 15 }
}
```

---

## 7. CSS listo para Ionic (`src/theme/variables.css`)

`shade` = color mezclado 12 % con negro; `tint` = 10 % con blanco (convención de Ionic).

```css
:root {
  /* Tokens QuePlan! — Light */
  --qp-primary: #087F5B;
  --qp-on-primary: #FFFFFF;
  --qp-bg: #F7FAF8;
  --qp-surface: #FFFFFF;
  --qp-text: #182923;
  --qp-muted: #64776E;
  --qp-border: #DEEAE3;
  --qp-soft: #E8F6EF;
  --qp-orange: #F4A346;

  /* Ionic */
  --ion-color-primary: #087F5B;
  --ion-color-primary-rgb: 8, 127, 91;
  --ion-color-primary-contrast: #FFFFFF;
  --ion-color-primary-contrast-rgb: 255, 255, 255;
  --ion-color-primary-shade: #077050;
  --ion-color-primary-tint: #218C6B;

  --ion-color-warning: #F4A346;
  --ion-color-warning-rgb: 244, 163, 70;
  --ion-color-warning-contrast: #182923;
  --ion-color-warning-contrast-rgb: 24, 41, 35;
  --ion-color-warning-shade: #D78F3E;
  --ion-color-warning-tint: #F5AC58;

  --ion-background-color: #F7FAF8;
  --ion-background-color-rgb: 247, 250, 248;
  --ion-text-color: #182923;
  --ion-text-color-rgb: 24, 41, 35;
  --ion-color-medium: #64776E;
  --ion-border-color: #DEEAE3;
  --ion-item-background: #FFFFFF;
  --ion-card-background: #FFFFFF;
  --ion-toolbar-background: #FFFFFF;
  --ion-tab-bar-background: #FFFFFF;
  --ion-tab-bar-color: #64776E;
  --ion-tab-bar-color-selected: #087F5B;
}

/* Dark: usa la clase .ion-palette-dark (Ionic 8) o el media query */
.ion-palette-dark,
:root.dark {
  --qp-primary: #39CFA2;
  --qp-on-primary: #0C1715;
  --qp-bg: #0C1715;
  --qp-surface: #152722;
  --qp-text: #F4FBF8;
  --qp-muted: #B1C8BE;
  --qp-border: #2A4138;
  --qp-soft: #20483B;
  --qp-orange: #F7B763;

  --ion-color-primary: #39CFA2;
  --ion-color-primary-rgb: 57, 207, 162;
  --ion-color-primary-contrast: #0C1715;
  --ion-color-primary-contrast-rgb: 12, 23, 21;
  --ion-color-primary-shade: #32B68F;
  --ion-color-primary-tint: #4DD4AB;

  --ion-color-warning: #F7B763;
  --ion-color-warning-rgb: 247, 183, 99;
  --ion-color-warning-contrast: #0C1715;
  --ion-color-warning-contrast-rgb: 12, 23, 21;
  --ion-color-warning-shade: #D9A157;
  --ion-color-warning-tint: #F8BE73;

  --ion-background-color: #0C1715;
  --ion-background-color-rgb: 12, 23, 21;
  --ion-text-color: #F4FBF8;
  --ion-text-color-rgb: 244, 251, 248;
  --ion-color-medium: #B1C8BE;
  --ion-border-color: #2A4138;
  --ion-item-background: #152722;
  --ion-card-background: #152722;
  --ion-toolbar-background: #152722;
  --ion-tab-bar-background: #152722;
  --ion-tab-bar-color: #B1C8BE;
  --ion-tab-bar-color-selected: #39CFA2;
}
```
