---
title: Plan Tabi 2.0
type: ejecucion
status: vivo
created: 2026-12-07
tags: [tabi, v2, plan, decisiones]
---

# Plan Tabi 2.0

> [!note] Origen
> Decisiones tomadas en la entrevista de diciembre de 2026, tras el rodaje real del
> viaje a Japón (noviembre de 2026). El fundador trajo 17 puntos de mejora; aquí queda
> qué se decidió para cada uno y por qué. Sustituye a las decisiones previas donde
> choca (ver "Qué cambia respecto a la 1.x").

## Decisiones

### V1 · Japón primero, construido como pack de destino
**Decisión:** Tabi 2.0 es "la app para viajar a Japón en español". El contenido de
destino (etiqueta, platos, zonas, márgenes de transporte, horarios efectivos) vive en
datos, no en código, para poder abrir otros destinos después.
**Por qué:** más de la mitad de la lista es específica de Japón; para cobrar hay que
ser la mejor opción de alguien concreto, y en genérico no se gana a Wanderlog.
**Descartado:** genérica con IA sin curar (falla justo donde falló en el viaje).

### V2 · App nativa nueva con Expo (React Native)
**Decisión:** interfaz nueva de cero en Expo. Android primero; iPhone antes del
lanzamiento público (compilación en la nube con EAS, sin Mac). Se porta el motor en
TypeScript (`lib/trips/*`, moneda, comparar, presupuesto) con sus tests. Supabase
sigue siendo el servidor. La web queda para landing, plantillas, guías y escritorio.
**Por qué:** el arranque lento, el mapa y los avisos en segundo plano son límites del
cascarón Capacitor que carga la web remota. Expo es la única opción nativa que
conserva el motor.
**Descartado:** evolucionar la web actual (recomendación inicial del asistente, no
elegida); Kotlin y Flutter (obligan a reescribir el motor).
**Coste asumido:** meses de reconstrucción antes de igualar lo que hoy existe.

### V3 · Orden: compañero de viaje, luego planificador
**Decisión:** la app nativa empieza por lo que se usa durante el viaje. Planificar a
fondo sigue en la web mientras tanto. Después, creación de viaje y planificación; al
final, el resto del contenido de Japón. La app 1.x queda congelada salvo arreglos
graves; los cambios de servidor se hacen una vez y sirven a ambas.

### V4 · Identidad visual: se decide con maquetas
**Decisión:** tres direcciones de las pantallas Hoy y ficha de lugar (fiel a la marca
actual, intermedia, rompedora) lado a lado. El fundador elige viendo.
**Resultado (2026-12-07):** tras ver también una mezcla de la intermedia y la rompedora
(D), el fundador eligió la **rompedora (C)** entera:
- Aspecto de panel de salidas de estación: esquinas rectas, sin tarjetas, líneas finas.
- Tipografía: IBM Plex Sans Condensed en mayúsculas para nombres y botones, IBM Plex
  Mono para horas, datos y etiquetas de estado, IBM Plex Sans para texto corrido.
- Nombre en japonés en grande, con el botón "Enseñar".
- Acento bermellón `#FF5B3A` (sustituye al coral), con texto oscuro encima.
- Tema oscuro y claro, siguiendo al sistema. La maqueta solo define el oscuro; el claro
  se deriva en `mobile/theme`.
- Playfair no pasa a la app 2.0.

**Pendiente:** validación del fundador en su móvil con Expo Go, sobre las pantallas Hoy
y ficha de lugar con contenido fijo.

### V5 · Base de conocimiento de lugares (sustituye a "Pregunta a la IA")
**Decisión:** ficha por lugar servida en cascada: verificada a mano → ya generada →
generada una vez con fuentes libres (Wikipedia, Wikivoyage, Wikidata, datos de Google,
búsqueda web) y guardada para todos. Encima, chat libre que responde buscando en esa
base. Se descarga con el viaje y se lee sin conexión.
**Por qué:** "Pregunta a la IA" fallaba por cuatro causas: cuota de IA a 0 en el plan
gratis, modelo sin fuentes, caché en memoria del servidor, y generación en la calle.
**Incluye:** horario efectivo de visita (última entrada, cierre del pabellón
principal), que es el que usa el cronograma; etiqueta interior/exterior; si da goshuin.

### V6 · Japonismo: enlace sí, ingesta no
**Decisión:** "Leer más en Japonismo" con enlace directo cuando exista artículo. Su
contenido no entra en la base (derechos de autor). La propuesta de colaboración se
deja para después del lanzamiento público.

### V7 · Entradas a mano
**Decisión:** dos vías de entrada: Compartir a Tabi desde cualquier app (PDF, imagen,
texto) y dirección de reenvío de correo por usuario. Cada entrada queda enlazada a su
parada y disponible sin conexión desde Hoy. Aviso antes del viaje de paradas con
entrada sin adjuntar.
**Descartado por ahora:** conectar Gmail (Google exige auditoría de seguridad de pago
para ese permiso).

### V8 · Transporte por zonas
**Decisión:** las ciudades del pack se dividen en zonas; la app agrupa paradas por
zona y avisa cuando un día cruza la ciudad. Márgenes de trayecto reales por ciudad y
modo. Cuando Google no da ruta, salto directo a Google Maps con origen y destino.
**Por qué:** en Kioto fallaron dos cosas: la app no daba ruta o la daba mal, y el
orden del día obligaba a cruzar la ciudad.

### V9 · Cobro: pase por viaje + afiliación
**Decisión:** planificar es gratis. Pago único por viaje que desbloquea el modo viaje
para todo el grupo (orientativo 9–15 €). Afiliación transparente en "Antes del viaje"
(eSIM, pases de tren, seguro, entradas).
**Sustituye a:** el freemium de tres niveles con suscripción.

### V10 · "Antes del viaje" como cuenta atrás personalizada
**Decisión:** línea de tiempo con tareas fechadas según el itinerario del usuario
(entradas que se agotan, eSIM, calculadora de pases con sus trayectos, trámite de
entrada, descarga offline), con avisos. De cada tarea cuelga un artículo de lectura.
Cada tarjeta muestra "revisado el…" y enlace a la web oficial.

### V11 · Goshuin y sellos turísticos: dos álbumes
**Decisión:** dos colecciones separadas con foto, lugar y fecha. Indicador en el mapa
del día de qué paradas ofrecen cada uno. El dato sin verificar se marca "sin
confirmar" y el usuario lo corrige al guardar. Insignias y retos, aparcados.

### V12 · Comida
**Decisión:** lista de platos típicos del pack con especialidad por región; botón
"Comer" por plato con sitios cercanos abiertos ahora; propuestas en los huecos de
comida del cronograma; lista "por probar" que avisa cuando estás en la región del
plato. Se presenta como "cerca y bien valorado", no como recomendación curada.
**Mercados (supuesto sin confirmar por el fundador):** horario real de los puestos,
día de cierre, qué probar, si solo aceptan efectivo, si se puede comer andando.
**Álbum de comidas (decidido el 31 dic 2026):** un álbum por usuario, de todo Japón,
al estilo de un álbum de cromos: marcas los platos que has probado y les pones nota.
La parte personal ya está construida (tabla `dish_log`). **Pendiente, sin fecha:** la
parte social — que la nota media de otros viajeros se vea en cada plato y sirva para
elegir. Se decide al llegar a esta fase.

### V13 · Clima con plan alternativo
**Decisión:** previsión por día y horas, avisos la víspera y por la mañana, y
propuestas concretas cuando llueve: mover lo exterior a la franja seca, intercambiar
dos días o sustituir por paradas interiores de la lista de deseos. Nunca se mueve una
parada con entrada adjunta u hora fija; solo se avisa.

### V14 · Takkyubin integrado en los cambios de hotel
**Decisión:** en cada cambio de alojamiento la app pregunta si se envían maletas. Si
sí: aviso con plazo, tarea en el día, resguardo y número de seguimiento, dirección del
destino en japonés, día de traslado planificado sin equipaje, coste al presupuesto.
Además, artículo de guía en "Antes del viaje". Consignas, fuera.

### V15 · Grupo en vivo y modo guía
**Decisión:** "visitado", el orden del día y los cambios son estado del viaje,
sincronizado en tiempo real. Una persona puede activar el modo guía; los demás pueden
"Seguir al guía" y reciben avisos push al marcar una parada o cambiar el plan. La foto
de cada lugar se resuelve en servidor al añadirlo. Conflictos sin conexión: gana el
último cambio, con el historial por día de respaldo.
**Por qué:** "visitado" vivía solo en el almacenamiento local de cada móvil y las
fotos dependían de que cada cliente las rellenara después.
**Aparcado:** ubicación de los miembros en el mapa.

### V16 · Crear viaje deslizando fotos
**Decisión:** primero ocho o diez tarjetas de gustos, luego un mazo corto de unos 30
lugares a medida. Sale un borrador con ciudades, noches, días por zonas, horarios
efectivos y tiempo para comer; lo que no cabe va a deseos. Sin fechas propone
duración y época. Funciona sin registro. La versión en grupo llega justo después.
**Restricción:** solo fotos con licencia reutilizable (Wikimedia Commons, Unsplash con
atribución, propias).

**Concretado el 15 dic 2026:**
- Catálogo: ruta clásica y extras (Tokio, Kioto, Osaka, Nara, Hiroshima, Miyajima,
  Hakone o Kawaguchiko, Kanazawa, Takayama, Nikko, Kamakura, Koyasan), unos 250 lugares.
- Vive en una tabla de Supabase, de lectura pública, editable desde una página de la
  web (`/admin/catalogo`) solo para las cuentas de una tabla de administradores.
- Fotos de Wikimedia Commons, con autor y licencia guardados, aprobadas una a una.
- Sin cuenta se hace todo: deslizar, ver el borrador y tocarlo; el viaje vive en el
  móvil. La cuenta se pide para conservarlo, compartirlo o añadir entradas, y el
  borrador se sube tal cual.
- El borrador se monta por reglas en el móvil, sin IA ni red. Con cuenta, un botón
  opcional pedirá a la IA que lo repase (después).
- Antes de deslizar: cuántos días (o fechas, opcional) y ritmo.
- Dos mazos: 8 a 10 tarjetas de gustos y luego unas 30 de lugares a medida.
- Orden: primero el recorrido entero con unas 40 fichas de Tokio y Kioto; después se
  llena el catálogo y se hace la página de administración.

**Concretado el 30 dic 2026:**
- Orden del asistente: días, ritmo, ciudades (deslizando), gustos (una pantalla de
  casillas), lugares ciudad por ciudad con sus platos típicos, y borrador.
- El borrador dice dónde faltan días: aviso en la fila de cada ciudad y total
  "necesitas N, tienes M" con botón para alargar el viaje.
- El viaje se guarda con su receta (respuestas y lista ordenada de cambios), solo en
  el móvil donde se creó. "Replanificar" reabre el borrador; al guardar se rehace el
  itinerario entero y se pierde lo cambiado a mano en el viaje, con aviso.
- Los cambios se guardan uno a uno, no como copias del viaje: se puede deshacer
  cualquiera suelto sin perder los posteriores. Historial agrupado por día.
- Cambios de parada en el borrador: quitar, mover a otro día de la ciudad y traer
  algo de "no caben". El orden dentro del día y los platos no se tocan ahí.
- Repaso con IA: clave de Tabi en el servidor, solo con cuenta, sin clave del
  usuario. Devuelve propuestas concretas que se aceptan o rechazan una a una, solo
  con lugares del catálogo; cada una entra como un cambio más de la lista.
- Pendiente: receta en la cuenta (otros dispositivos) e historial de lo cambiado a
  mano dentro del viaje ya guardado.
- Idea apuntada (2 ene 2027), sin fecha: botón «Recomiéndame» en «Qué hay cerca».
  Con los gustos del viaje y el plan del día, la IA marca tres puntos y dice por
  qué (de camino, abierto a esa hora, encaja con lo elegido). La ficha del punto no
  lleva IA: enseña datos de Google y un cálculo de desvío y horario. Se decide junto
  con el límite de usos de IA por usuario.

### V17 · En la calle, la ficha es el centro
**Decisión:** tocar una parada en Hoy abre su ficha a pantalla completa con un mapa
pequeño de orientación, botones fijos de Cómo llegar y Marcar visitado, y deslizar
para pasar a la anterior o siguiente. El mapa completo es una pestaña aparte.
**Por qué:** en la 1.x tocar el nombre llevaba al mapa y la previa tapaba la ficha.

### V18 · Calendario y prueba de campo
**Decisión:** lanzamiento público en otoño de 2027, para llegar a quienes planifican
la primavera de 2028. Prueba de campo en un viaje corto del fundador en primavera de
2027, más simulación con ubicación falsa.

| Fase | Contenido | Cuándo (orientativo) |
|---|---|---|
| 0 | Maquetas, proyecto Expo, datos locales y sincronización, cambios de servidor | dic 2026 – ene 2027 |
| 1 | Compañero de viaje: Hoy, ficha, mapa, grupo en vivo, entradas, clima, guía del lugar | feb – may 2027 |
| Prueba | Viaje corto real con la fase 1 | primavera 2027 |
| 2 | Crear viaje deslizando, "Antes del viaje", transporte por zonas | jun – ago 2027 |
| 3 | Comida, álbumes, takkyubin, mercados; pase de pago y afiliación; iPhone | ago – oct 2027 |
| Lanzamiento | Público, con landing y guías web | oct 2027 |

Las fechas dependen de la dedicación semanal del fundador, que no está fijada.

## Qué cambia respecto a la 1.x

- "Nativa solo con tracción" (D2) deja de valer: la 2.0 es nativa desde el principio.
- El freemium de tres niveles se sustituye por pase por viaje más afiliación.
- "Todo sobre el mapa" al estilo Wanderlog deja de ser la regla en la pantalla Hoy.
- Playfair se queda en la web 1.x; la app 2.0 usa IBM Plex (ver V4).

## Competencia: Nippon2Go (visto el 15 dic 2026)

App gratuita para planificar Japón, de un solo desarrollador español. iPhone y
Android, 7 idiomas, versión nueva cada pocos días (iba por la 3.6). Pocas descargas
todavía (6 reseñas en Google Play, 2 en App Store). Catálogo cerrado de unos 125
lugares en 10 ciudades; el viaje vive en el móvil y la copia en la nube es manual.
Gana dinero con afiliación (Booking, Klook, Airalo, Skyscanner, IATI, Preply). Su
punto fuerte es el antes del viaje; el de Tabi, el durante. Datos de su web y de las
fichas de tienda, sin haber probado la app.

**Regla:** no se cambia el orden del plan por esto. Cada idea se decide cuando llegue
la fase o la decisión con la que encaja.

| Idea de Nippon2Go | Cuándo se decide |
|---|---|
| Arreglo en un toque en los avisos ("cerrado ese día" → "Pasarlo al martes") | Fase 1, al repasar los avisos del día en la pantalla Hoy |
| Aviso cada mañana con el plan del día, y la víspera de cambiar de ciudad | Fase 1, con los avisos del grupo (V15) |
| Widget "tu plan de hoy" en la pantalla de inicio | Fase 1, después de la prueba de campo |
| "Ya está en el Día 3" al añadir un lugar repetido | Fase 1, al tocar el alta de paradas |
| Añadir el viaje al calendario del móvil, en hora de Japón | Fase 2 |
| Bienvenida que monta el viaje con fechas y ciudades; rutas listas | Fase 2, junto a crear viaje deslizando (V16) |
| Checklist antes del viaje (Visit Japan Web, eSIM, seguro) | Fase 2, "Antes del viaje" (V10) |
| "¿Cuándo ir?" por meses (sakura, koyo, temporada alta) | Fase 2, "Antes del viaje" (V10) |
| Enlaces de afiliado donde tocan: entrada en la parada, Shinkansen bajo el tramo, hotel con fechas puestas | Fase 3, cobro (V9) |
| Gastos del viaje con cambio de moneda y "saldar cuentas" | Fase 3; la web 1.x ya tiene reparto por persona |

## Cabos sueltos

- Qué fallaba exactamente al abrir Google Maps desde el móvil (punto 1 de la lista).
- Qué información faltó en los mercados (se trabaja con un supuesto).
- Horas semanales del fundador y si hay viaje previsto en 2027.
- Si alguien del grupo usa iPhone.
- Qué app considera moderna el fundador, como referencia para las maquetas.
