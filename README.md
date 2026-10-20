# QuePlan! — Paso 01: iniciar el proyecto

QuePlan! será una aplicación móvil híbrida para descubrir lugares cercanos, cafeterías, restaurantes, miradores y joyas ocultas. Basada en **Ionic React + TypeScript + Vite + Capacitor**.

**Estado actual:** solamente una pantalla de bienvenida. Las demás funcionalidades se añadirán mediante commits posteriores para mantener un historial de desarrollo genuino.

## Requisitos

- Node.js LTS y npm.
- Git.
- VS Code (opcional).

## Instalar y ejecutar

```bash
npm install
npm run dev
```

Abre la dirección local que muestre Vite. Para comprobar la compilación:

```bash
npm run typecheck
npm run build
```

Al ejecutar `npm install`, se genera `package-lock.json`: **agrégalo también al primer commit**.

## Primer commit: registra tu trabajo desde tu propia cuenta

```bash
git init
# Ejecuta npm install y npm run build antes de hacer el commit.
git add .
git commit -m "chore: inicializar proyecto Ionic React y Capacitor"
git branch -M main
git log --oneline -1
```

Para publicar en un repositorio vacío creado por ti en GitHub:

```bash
git remote add origin https://github.com/TU-USUARIO/queplan.git
git push -u origin main
```

No copies el proyecto anterior completo de golpe: avanzaremos un commit funcional a la vez. Conserva capturas de las verificaciones cuando tu profesor te las pida.

## Relación con Figma

Diseño: https://www.figma.com/design/b4VVrQDqhQn1QNu2IM7cPf

Próximo paso: configurar la identidad visual (tokens de color y tipografía) de QuePlan! en un segundo commit.

## Entorno Android (Capacitor 8)

El entorno Android se genera de forma reproducible desde las dependencias del
repositorio. Consulta [la guía de Capacitor y Android](docs/CAPACITOR_ANDROID.md).

```bash
npm ci
npm run android:init   # primera vez: crea android/ y sincroniza plugins
npm run android:open   # abre Android Studio
```

Tras cambios en Ionic o plugins, utiliza `npm run android:sync`.
La compilación de APK debug también se verifica en el workflow de GitHub Actions.

## Entorno iOS (Capacitor 8)

La misma app Ionic puede compilarse para iOS. En una Mac con Xcode 26+:

```bash
npm ci
npm run ios:init     # primera vez: genera ios/ y prepara permisos
npm run ios:open
```

Después de cambios en plugins o código web, usa `npm run ios:sync`.
Consulta [configuración y pruebas iOS](docs/CAPACITOR_IOS.md). GitHub Actions
compila la app para el simulador en macOS sin certificados de firma;
no genera IPA para instalar en un iPhone físico.
