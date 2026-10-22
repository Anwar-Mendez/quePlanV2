# QuéPlan! — Definición del Producto Mínimo Viable (MVP)

*Proyecto integrador: Desarrollo de Aplicaciones Híbridas*

*Categoría:* Turismo y experiencias
*Ubicación inicial:* Cancún, Quintana Roo, México
*Modalidad:* Aplicación móvil híbrida
*Horizonte de entrega:* Final del semestre académico
*Equipo:* 5 integrantes

## 1. Descripción general del MVP

QuéPlan! será una aplicación móvil híbrida diseñada para facilitar el descubrimiento y la selección de lugares, actividades y experiencias recreativas en Cancún, mediante recomendaciones personalizadas que consideren las preferencias y el contexto inmediato del usuario.

El Producto Mínimo Viable (MVP) consistirá en una primera versión completamente funcional de la aplicación, construida sobre un catálogo inicial de aproximadamente *20 lugares previamente registrados, verificados y clasificados*.

A diferencia de un directorio tradicional, QuéPlan! permitirá que el usuario indique qué tipo de experiencia busca, con quién desea realizarla, cuál es su presupuesto aproximado y en qué zona se encuentra o desea explorar. A partir de estos criterios, el sistema presentará recomendaciones relevantes y justificadas, reduciendo el tiempo necesario para encontrar una opción adecuada.

Como diferenciador tecnológico, se implementará un mecanismo de recomendación contextual que combine filtros convencionales con búsqueda por similitud semántica, utilizando PostgreSQL y la extensión vectorial pgvector.

El objetivo no será desarrollar un sistema de inteligencia artificial complejo, sino aprovechar tecnologías existentes para implementar un recomendador sencillo, funcional y escalable.

La propuesta priorizará una experiencia de usuario intuitiva, un backend estable y una integración móvil real, asegurando que todas las funcionalidades esenciales puedan demostrarse al finalizar el semestre.

## 2. Objetivo general

Desarrollar e implementar una aplicación móvil híbrida funcional que permita a residentes y visitantes de Cancún descubrir lugares y actividades recreativas mediante filtros y recomendaciones contextualizadas, considerando variables como intereses, presupuesto, compañía, tipo de experiencia y ubicación geográfica.

### Objetivos específicos

1. Construir un catálogo digital inicial de lugares de Cancún, organizados mediante categorías y atributos relevantes para la recomendación.
2. Implementar una interfaz móvil que permita explorar lugares, consultar sus características y seleccionar preferencias.
3. Desarrollar un sistema de recomendaciones que combine filtros estructurados con búsqueda por similitud semántica utilizando pgvector.
4. Incorporar geolocalización opcional para considerar la cercanía del usuario y facilitar la navegación hacia los establecimientos.
5. Integrar frontend, backend y base de datos en una aplicación híbrida ejecutable en dispositivos Android.
6. Validar el funcionamiento del MVP mediante pruebas funcionales y escenarios representativos de uso.

## 3. Funcionalidades principales del MVP

### F1. Catálogo inicial de lugares y experiencias

La aplicación contará con un catálogo previamente registrado de 20 lugares reales de Cancún, seleccionados por su variedad, accesibilidad e interés recreativo.

Los lugares se clasificarán inicialmente en cuatro o cinco categorías, tales como:

- Gastronomía y cafeterías.
- Naturaleza y actividades al aire libre.
- Cultura y entretenimiento.
- Recreación y convivencia.
- Vida nocturna.

Cada lugar tendrá atributos estructurados como nombre, descripción, categoría, ubicación, rango aproximado de precios, tipo de ambiente, público recomendado e imágenes autorizadas.

*Alcance del MVP:* La información será registrada por scrapping y revisada manualmente. Un sistema semiautomático de recolección de datos y no necesita un panel administrativo completo.

### F2. Exploración, búsqueda y filtros

El usuario podrá consultar el catálogo de lugares disponibles y reducir las alternativas mediante filtros sencillos.

Los filtros principales serán categoría, rango de presupuesto por persona y zona de Cancún.

De manera opcional, cuando el usuario autorice el acceso a su ubicación, podrá priorizar lugares cercanos.

La exploración deberá funcionar de forma independiente del recomendador, permitiendo utilizar la aplicación incluso cuando el usuario todavía no tenga definido qué desea hacer.

*Alcance del MVP:* Búsqueda por nombre, navegación por categorías y aplicación de filtros combinables.

### F3. Selección del contexto del usuario

QuéPlan! incorporará un formulario breve que permita conocer las características del plan que busca el usuario.

Las variables consideradas serán:

- *Perfil:* residente o visitante.
- *Compañía:* solo, pareja, amigos o familia.
- *Intención:* comer, relajarse, divertirse, conocer algo nuevo o realizar actividades al aire libre.
- *Presupuesto:* rango de gasto aproximado por persona.
- *Ubicación:* zona seleccionada o posición actual, si se autoriza.

El formulario deberá ofrecer opciones predeterminadas para reducir el esfuerzo del usuario y simplificar el procesamiento de la información.

No será necesario crear una cuenta ni completar un perfil permanente.

*Alcance del MVP:* El contexto se seleccionará al solicitar una recomendación, sin requerir almacenamiento de historial personal.

### F4. Sistema de recomendación contextual y semántica

Esta funcionalidad constituirá el principal diferenciador tecnológico del MVP.

El sistema analizará las preferencias proporcionadas por el usuario y recuperará los lugares que mejor correspondan con su contexto.

La recomendación funcionará mediante dos mecanismos complementarios:

*Filtrado estructurado:* Se descartarán o priorizarán lugares de acuerdo con restricciones objetivas, como presupuesto, categoría y distancia, cuando esté disponible.

*Búsqueda semántica:* Se utilizarán representaciones vectoriales (embeddings) de las descripciones y características de los lugares para identificar coincidencias entre lo que el usuario desea y las experiencias disponibles.

Los vectores se almacenarán en PostgreSQL mediante pgvector, evitando implementar una base de datos vectorial independiente.

El sistema mostrará inicialmente las tres mejores recomendaciones disponibles e incluirá una explicación breve de su pertinencia, basada en las características registradas del lugar.

Por ejemplo:

“Te recomendamos este café porque buscas un lugar tranquilo para conversar con tu pareja y se encuentra dentro de tu presupuesto.”

*Alcance del MVP:* Recomendación contextual real sobre el catálogo registrado, sin entrenamiento de modelos propios, predicción de comportamientos ni generación de respuestas mediante un chatbot.

### F5. Ficha informativa del lugar

Cada establecimiento contará con una pantalla de detalle donde el usuario pueda consultar sus principales características.

La ficha mostrará nombre, fotografía, descripción, categoría, rango de precio, dirección, ubicación y características de la experiencia.

Cuando existan datos verificados, también podrán incluirse horarios aproximados o enlaces oficiales.

Se incorporará un botón para abrir la ubicación del lugar en una aplicación de mapas externa.

*Alcance del MVP:* Consulta de información y acceso a indicaciones externas. No se implementarán reservaciones, pagos ni navegación GPS propia.

### F6. Función «¿Qué plan?» y «Sorpréndeme»

Se incorporará una interacción rápida y diferenciadora para facilitar la toma de decisiones.

El botón *«¿Qué plan?»* utilizará el contexto proporcionado por el usuario para mostrar las mejores opciones recomendadas.

Adicionalmente, *«Sorpréndeme»* seleccionará una alternativa entre los lugares mejor evaluados por el recomendador y compatibles con los filtros establecidos.

Esto ofrecerá una experiencia dinámica sin necesidad de generar itinerarios complejos.

*Alcance del MVP:* Selección de un lugar recomendado y presentación de sus detalles. La creación de planes completos con múltiples actividades se reservará para una versión posterior o una mejora opcional.

## 4. Funcionalidad de ampliación: «Arma mi plan»

Como objetivo adicional, sujeto al cumplimiento de las funcionalidades prioritarias, se contempla implementar una primera versión de generación automática de planes.

Esta función permitiría que el usuario solicite una propuesta compuesta por dos actividades complementarias, considerando su presupuesto, intereses y una zona geográfica determinada.

Por ejemplo, para una salida en pareja, la aplicación podría recomendar una cafetería seguida de un paseo recreativo cercano.

Para mantener la viabilidad, el plan se construiría mediante reglas predefinidas y combinaciones de lugares existentes, sin depender de un modelo generativo ni de una integración avanzada con servicios turísticos.

*Esta funcionalidad no será obligatoria para considerar terminado el MVP.* Su desarrollo estará condicionado a que la aplicación principal se encuentre integrada, probada y estable.

## 5. Arquitectura tecnológica propuesta

El MVP utilizará herramientas compatibles con el planteamiento técnico inicial del equipo.

| Tecnología            | Responsabilidad                                            |
| --------------------- | ---------------------------------------------------------- |
| Ionic + TypeScript    | Interfaz, navegación, formularios y lógica de presentación |
| Capacitor             | Empaquetado móvil y acceso a funcionalidades nativas       |
| Supabase              | Servicios de backend y acceso a los datos                  |
| PostgreSQL            | Almacenamiento estructurado de lugares y categorías        |
| pgvector              | Almacenamiento y comparación de embeddings                 |
| Supabase Storage      | Almacenamiento de imágenes                                 |
| Capacitor Geolocation | Obtención opcional de ubicación                            |
| Git y GitHub          | Colaboración, documentación e historial de desarrollo      |

La arquitectura se mantendrá deliberadamente sencilla, evitando servidores propios, microservicios y sistemas de procesamiento que no sean indispensables.

Los embeddings de los lugares se generarán previamente y quedarán almacenados en la base de datos. Cuando el usuario solicite una recomendación, se procesará su consulta contextual a través de un servicio de backend, que realizará la búsqueda correspondiente.

Las credenciales de servicios externos permanecerán del lado del servidor.

Como mecanismo de contingencia, el sistema podrá ofrecer resultados mediante filtros convencionales si el servicio de generación de embeddings no se encuentra disponible.

## 6. Justificación de la viabilidad

El desarrollo de QuéPlan! como MVP es viable dentro del periodo académico siempre que se limite el alcance y se priorice la integración progresiva de las funcionalidades esenciales.

En primer lugar, el proyecto no requiere construir una plataforma turística con información de todos los establecimientos de Cancún. Un catálogo controlado de entre 30 y 40 lugares permitirá demostrar el proceso completo de exploración, filtrado y recomendación sin asumir la complejidad de administrar grandes volúmenes de información.

En segundo lugar, la utilización de Supabase como servicio administrado reducirá el esfuerzo de implementación y mantenimiento del backend, permitiendo concentrar los recursos del equipo en la lógica de recomendaciones y la experiencia móvil.

Asimismo, la incorporación de pgvector permitirá experimentar con recomendaciones semánticas sin desarrollar ni entrenar modelos de aprendizaje automático. Esto proporciona un componente tecnológico relevante y demostrable, conservando una arquitectura accesible para un equipo universitario.

Otro factor favorable es la distribución existente de responsabilidades entre cinco integrantes, con funciones de frontend móvil, backend, integración nativa, DevOps, UI/UX y aseguramiento de calidad. Esta organización permite desarrollar módulos de manera paralela, siempre que se definan contratos de datos y puntos de integración desde las primeras etapas.

Finalmente, el proyecto evitará funcionalidades de alta complejidad o de escaso valor para la validación inicial, tales como pagos, reservaciones, publicación de reseñas, redes sociales internas y generación avanzada de itinerarios.

La viabilidad se fundamenta, por lo tanto, en *un alcance reducido, tecnologías reutilizables, datos controlados y entregables verificables*, y no en la cantidad de funcionalidades desarrolladas.

## 7. Alcance y exclusiones del MVP

El MVP incluirá obligatoriamente un catálogo de lugares, filtros, selección contextual, recomendaciones respaldadas por datos reales, fichas informativas, geolocalización opcional y ejecución en Android.

Quedarán fuera de la entrega obligatoria:

- Registro de usuarios y perfiles personalizados permanentes.
- Sistema de calificaciones y reseñas.
- Pagos, compras y reservaciones.
- Chatbot de inteligencia artificial.
- Panel completo de administración de negocios.
- Sincronización avanzada y funcionamiento sin conexión mediante SQLite.
- Generación de itinerarios complejos.
- Aplicaciones nativas independientes para Android e iOS.

Estas funcionalidades podrán incorporarse en etapas posteriores, según la evolución del producto y los resultados de las pruebas.

## 8. Criterios de aceptación de la entrega

Se considerará que QuéPlan! ha alcanzado el estado de MVP funcional cuando:

1. La aplicación pueda instalarse y ejecutarse en un dispositivo Android mediante una compilación funcional.
2. Exista un catálogo de al menos 30 lugares reales, clasificados y consultables desde una base de datos.
3. Los filtros permitan reducir correctamente los resultados de búsqueda.
4. El usuario pueda introducir su contexto y recibir hasta tres recomendaciones acordes con los criterios proporcionados.
5. La recomendación utilice efectivamente una consulta de similitud vectorial mediante pgvector, combinada con filtros estructurados.
6. El usuario pueda consultar la ficha de un lugar y abrir su ubicación en mapas externos.
7. La aplicación funcione aunque se niegue el permiso de geolocalización.
8. El sistema maneje correctamente los casos en los que no existan lugares compatibles con los filtros.
9. Los flujos principales hayan sido verificados mediante pruebas funcionales y documentados.
10. El repositorio incluya código fuente, instrucciones de ejecución, configuración necesaria e historial de cambios verificable.

## 9. Plan de ejecución

El desarrollo se organizará en cuatro etapas secuenciales, permitiendo validar cada componente antes de incorporar nuevas funcionalidades.

*Etapa 1 — Fundamentos y catálogo.* Definición de interfaces, estructura de base de datos, configuración de Supabase y registro de los lugares iniciales.

*Etapa 2 — Aplicación funcional básica.* Desarrollo de las pantallas, conexión con el backend, listado de lugares, filtros y fichas informativas.

*Etapa 3 — Recomendador e integración nativa.* Implementación de embeddings, búsquedas con pgvector, ranking de recomendaciones, geolocalización y botones de recomendación rápida.

*Etapa 4 — Integración, pruebas y entrega.* Validación de escenarios, corrección de errores, pruebas en dispositivos Android, documentación y generación del entregable final.

Solo cuando las cuatro etapas se encuentren completadas se evaluará la implementación de la función adicional «Arma mi plan».

## 10. Resultado esperado

Al finalizar el semestre, el equipo entregará una aplicación híbrida instalable y funcional que permita a una persona descubrir lugares en Cancún, expresar qué tipo de actividad busca y recibir recomendaciones contextualizadas a partir de información almacenada en una base de datos real.

El proyecto demostrará competencias de diseño de interfaces, desarrollo móvil híbrido, integración de servicios, administración de bases de datos, búsqueda vectorial, acceso a funcionalidades nativas, control de versiones y aseguramiento de calidad.

El éxito del MVP no dependerá de abarcar toda la oferta turística de Cancún, sino de demostrar que la propuesta de valor de QuéPlan! puede funcionar de principio a fin con una selección limitada de lugares.

*QuéPlan! se entregará como un producto mínimo, pero funcional, verificable y técnicamente preparado para evolucionar hacia un recomendador más avanzado y un generador de experiencias personalizadas.*