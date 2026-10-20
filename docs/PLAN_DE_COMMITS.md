# Plan de desarrollo incremental — QuePlan!

Los números son una propuesta de hitos, **no** un historial preexistente. Crear cada commit solamente después de realizar y verificar el cambio indicado.

| # | Tipo / alcance | Criterio para el commit |
|---|---|---|
| 01 | chore: inicializar Ionic React y Capacitor | La pantalla de bienvenida compila y se muestra. |
| 02 | style: agregar tema y tokens de QuePlan | Colores, tipografía y layout base visibles. |
| 03 | feat: crear navegación por pestañas | Funcionan Inicio, Mapa, Guardados y Perfil. |
| 04 | feat: definir datos y modelos de lugares | Datos de prueba tipados; sin backend inventado. |
| 05 | feat: mostrar tarjetas de lugares en Inicio | Tarjetas responsive con datos de prueba. |
| 06 | feat: agregar detalle del lugar | Ruta y detalle visibles al tocar una tarjeta. |
| 07 | feat: implementar filtros y búsqueda | Cambios observables en resultados. |
| 08 | feat: guardar lugares favoritos | Persistencia y vista de Guardados. |
| 09 | feat: obtener ubicación y calcular distancias | Manejo de permisos y errores. |
| 10 | feat: capturar y almacenar fotos | Prueba web y prueba nativa cuando esté disponible. |
| 11 | feat: registrar reseñas locales | Altas y visualización de reseñas en dispositivo. |
| 12 | style: adaptar pantallas grandes y modo oscuro | Adaptación móvil/tableta y accesibilidad. |
| 13 | test: añadir pruebas y validación | Pruebas automáticas en funciones centrales. |
| 14 | docs: completar manual y entrega | README, evidencia y limitaciones documentadas. |

## Evidencias auténticas

Al terminar cada cambio, verificar y ejecutar:

```bash
git status
git diff --stat
git add .
git commit -m "mensaje correspondiente al cambio"
git log --oneline --decorate -5
```

Se recomienda adjuntar en la entrega las capturas reales de la funcionalidad, de `git log` y de los commits en GitHub. No cambiar fechas, no simular autorías ni reescribir el historial para aparentar un proceso distinto.
