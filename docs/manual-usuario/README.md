# Manual de usuario · entrega E4

El artefacto **queplan-manual-usuario** se genera solo en una ejecución manual (`workflow_dispatch`) del workflow **Catalogo Ionic - integracion ANDY** (`.github/workflows/catalog-ci.yml`) con los secretos de QA; no se publica en cada PR. En Actions ese es el nombre visible; `catalogo-web` es el job que produce el artefacto. Abra esa ejecución (Actions → **Catalogo Ionic - integracion ANDY** → *Run workflow*), confirme la revisión seleccionada y descargue el artefacto; en el check del PR no está disponible. Contiene el PDF independiente, una copia HTML autocontenida, la sección 5 editable para Fran, las ocho figuras PNG y el identificador de compilación. El APK de la misma revisión se descarga del check **android-debug**, que sí corre en PR y push.

## Reproducir las capturas

1. Use el commit registrado en el archivo VERSION.txt de la entrega. Instale Node 22, ejecute `npm ci` y configure las dos variables públicas de Supabase que usa el workflow del catálogo.
2. Ejecute `npm run typecheck` y `npm run build`. Instale el navegador con `npm install --no-save --package-lock=false playwright@1.56.1` y `npx playwright install chromium`.
3. Ejecute `npm run preview -- --host 127.0.0.1 --port 4173`. En otra terminal, desde la raíz, ejecute:
```sh
node --test scripts/home-smoke.mjs scripts/profile-smoke.mjs scripts/plan-smoke.mjs
node scripts/geolocation-smoke.mjs
node scripts/offline-plan-ui-smoke.mjs
node scripts/manual-usuario.mjs
```
4. Abra `entrega-manual/Manual_QuePlan.pdf`. Verifique las ocho secciones y la correspondencia de las figuras con el commit. La CI genera el mismo paquete y valida el número de páginas del PDF. Las capturas son de la compilación web de Ionic en Chromium móvil; la instalación física no forma parte de esta prueba.
