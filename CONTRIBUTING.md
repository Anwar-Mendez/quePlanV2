# Guía de contribución — QuéPlan!

Esta guía define cómo colaboramos en el repositorio y cómo dejamos evidencias individuales de desarrollo. Se aplica **a partir de la adopción de esta política**; no renombramos ramas antiguas ni reescribimos commits previos.

## 1. Metodología: GitHub Flow

- `main` es la única rama permanente y representa el código integrado y validado. **No hacer commits ni push directos a `main`.**
- Cada tarea se realiza en una rama temporal creada desde `main` actualizado. Una tarea puede incluir varios commits relacionados.
- Los cambios se integran con **Pull Request (PR)** hacia `main`, revisión de **al menos un compañero distinto del autor**, y checks requeridos aprobados.
- Resolver conflictos y observaciones antes de fusionar. Utilizar **Create a merge commit** para conservar el historial de commits individuales.
- Después del merge, eliminar la rama temporal remota y local. Vincular el PR con la tarjeta de Trello y moverla a Hecho.
- Si GitHub todavía no obliga técnicamente la revisión o checks mediante protección de rama, **la regla sigue siendo obligatoria para el equipo**. No interpretar la ausencia de checks como pruebas superadas.
- Nunca realizar merges con checks fallidos, ni registrar aprobaciones propias como revisiones independientes.

## 2. Nombres de ramas

Formato: `tipo/descripcion-corta`. Usar minúsculas, palabras separadas con guiones, sin espacios, acentos ni nombres de integrantes. La autoría se registra en Git/GitHub, no en el nombre de la rama.

| Prefijo | Uso | Ejemplo |
| --- | --- | --- |
| `feature/` | Nueva funcionalidad, pantalla, integración o mejora funcional | `feature/mapa-interactivo` |
| `fix/` | Reparación de un fallo o comportamiento incorrecto | `fix/error-navegacion` |
| `docs/` | Modificación exclusiva de documentos, guías y README | `docs/convencion-github-flow` |
| `chore/` | Mantenimiento técnico, configuración, dependencias o infraestructura (incluye CI cuando es tarea independiente) | `chore/configurar-capacitor` |

Las ramas preexistentes (por ejemplo, `catalogo-filtros-supabase2`) mantienen su nombre e historial. La convención se aplica a todas las ramas **nuevas**.

## 3. Mensajes de commits: Conventional Commits

Formato: `tipo(alcance): descripcion breve`. El alcance es opcional si no agrega información. Usar prefijo en inglés, descripción en español, preferentemente verbo en infinitivo; describir qué cambió. No crear commits vacíos/artificiales para sumar contribuciones.

| Tipo | Cuándo usarlo | Ejemplo |
| --- | --- | --- |
| `feat` | Incorporar una capacidad nueva visible o funcional | `feat(mapa): agregar marcadores de lugares` |
| `fix` | Corregir un error | `fix(filtros): corregir rango de presupuesto` |
| `docs` | Actualizar documentación | `docs: explicar politica de contribuciones` |
| `refactor` | Reorganizar código sin cambiar el comportamiento | `refactor(catalogo): separar consultas de interfaz` |
| `test` | Agregar o corregir pruebas | `test(filtros): cubrir resultados vacios` |
| `chore` | Mantenimiento, herramientas o dependencias | `chore: actualizar dependencias` |
| `ci` | Cambiar pipelines y automatizaciones de integración continua | `ci: agregar verificacion de android` |

**Alcances sugeridos** (no son todos obligatorios): `ui` (componentes/pantallas), `navegacion` (rutas), `catalogo` (lugares/consultas/filtros), `recomendaciones` (motor de sugerencias), `mapa` (mapa/geolocalización), `plataforma` (Ionic/Capacitor/Android/iOS). No inventar varios nombres para el mismo módulo.

**Diferencia importante:** las ramas usan `feature/` pero los commits usan `feat`; `ci`, `refactor` y `test` son **tipos de commit**, no prefijos adicionales de ramas.

## 4. Flujo completo de una tarea

Ejemplo: corregir el mapa que no inicia centrado en Cancún. Se toma una tarjeta de Trello y se desarrolla desde el repositorio clonado:

```bash
git status                          # revisar cambios pendientes
git switch main
git pull --ff-only origin main      # actualizar main sin crear merges locales
git switch -c fix/mapa-centrado-cancun
# Modificar el código y realizar pruebas acordes al cambio
git status
git diff
git add src/app/pages/map           # ajustar a las rutas realmente cambiadas
git diff --cached                   # comprobar el contenido antes del commit
git commit -m "fix(mapa): corregir centrado inicial en Cancun"
git push -u origin fix/mapa-centrado-cancun
```

En **GitHub > Pull requests > New pull request**: seleccionar **base: `main`**, **compare: `fix/mapa-centrado-cancun`**. Usar un título descriptivo (p. ej. `fix(mapa): corregir centrado inicial en Cancun`) y documentar:

1. Qué problema resuelve y qué se modificó.
2. Tarjeta de Trello relacionada y responsable.
3. Pruebas ejecutadas y resultados; si alguna no se realizó, explicar por qué.
4. Capturas o evidencias cuando afectan UI o comportamiento nativo.
5. Riesgos, pendientes o aspectos que requieran revisión.

Solicitar la revisión de un compañero. El revisor inspecciona **Files changed > Review changes**, deja observaciones o selecciona **Approve > Submit review**. Comprobar los checks obligatorios. Si una revisión solicita cambios, corregir en la misma rama, crear commits descriptivos y actualizar el PR.

Solo después de contar con una aprobación de alguien distinto del autor, verificaciones exigidas satisfactorias y resolución de observaciones, elegir **Merge pull request > Create a merge commit > Confirm merge**. Eliminar la rama remota en GitHub. Luego, en el equipo local:

```bash
git switch main
git pull --ff-only origin main
git branch -d fix/mapa-centrado-cancun
```

Si la rama dejó de estar actualizada, sincronizarla con `main`, resolver los conflictos y repetir verificaciones antes del merge. No utilizar `git push --force` sobre ramas compartidas sin coordinación.

## 5. Verificaciones y evidencia

- Para cambios de aplicación, ejecutar al menos `npm run typecheck` y `npm run build`; probar la función afectada según corresponda. Para Capacitor, complementar con verificaciones Android/iOS cuando estén disponibles en la rama.
- Para documentación, revisar enlaces, comandos, Markdown, coherencia con el estado real de la rama y que la modificación no afecte código.
- Los checks de GitHub Actions pueden variar entre ramas: **no afirmar que una prueba pasó si no se ejecutó**.
- Mantener autorías reales en Git; cada integrante usa su cuenta y configuración de identidad. No hacer commits en nombre de otro.
- Registrar en Trello responsable, avance y enlace al PR. En la presentación pueden mostrarse commits, PRs, revisiones y resultados de CI como evidencias.
- No subir credenciales, secretos ni archivos `.env` con claves privadas.

## 6. Checklist antes del merge

- [ ] Rama con prefijo autorizado y cambios limitados a la tarea.
- [ ] Commits descriptivos conforme a Conventional Commits.
- [ ] PR con explicación, enlace a Trello y pruebas/evidencias.
- [ ] Revisión aprobada por un compañero diferente del autor.
- [ ] Checks requeridos aprobados y pruebas pertinentes documentadas.
- [ ] Conflictos resueltos y sin secretos ni cambios ajenos a la tarea.

## Referencias

- [GitHub Flow (GitHub Docs)](https://docs.github.com/es/get-started/using-github/github-flow)
- [Conventional Commits 1.0.0](https://www.conventionalcommits.org/es/v1.0.0/)
