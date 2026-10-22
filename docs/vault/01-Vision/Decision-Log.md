---
title: Decision Log (ADR ligero)
type: decision-log
status: vivo
created: 2026-08-03
tags: [tabi, decisiones, adr]
---

# Decision Log

> [!note] Formato
> Cada entrada: **Decisión / Por qué / Descartado**. Fechas = cuándo se fijó.
> Las lecciones de ingeniería van al final — son decisiones también.

## Producto

### D1 · Posicionamiento: Wanderlog-bonito pero rápido (2026-05)
**Decisión:** copiar los patrones buenos de Wanderlog (mapa+itinerario, ficha rica,
sugerencias) compitiendo en velocidad y español.
**Por qué:** el fundador: "me gusta cómo se ve Wanderlog, no soporto que sea lento".
**Descartado:** diferenciarse por estética "editorial luxe" (se probó en mockups y se rechazó).

### D2 · MVP web-first, APK como cascarón (2026-05 → 2026-06)
**Decisión:** Next.js PWA en Vercel; Android = Capacitor cargando la URL remota
(`server.url`), arrancando en `/launch`.
**Por qué:** cada deploy web actualiza la app instalada al instante; solo se recompila
APK al tocar config nativa. TWA no daba plugins; RN/Kotlin = semanas sin tracción.
**Descartado:** TWA (sin GPS/notifs), React Native ya (4-6 sem), Kotlin (8-10 sem),
Flutter (equipo sin Dart). RN queda como paso 2 **si** hay ~500+ usuarios y demanda
de turn-by-turn con voz.

### D3 · Freemium 3 tiers, Stripe después (2026-05-31)
**Decisión:** Free $0 / Pro $4.99 mes ($49 año) / Agencia $29+; tablas `subscriptions`
y `user_quota` desde ya (todos free); Stripe se conecta con ~10-20 early adopters.
Cuotas: free 2 viajes·15 lugares (50 con opt-in de plantillas)·100 llamadas mapa;
IA y "Cómo llegar" = Pro.
**Por qué:** el coste variable real son las APIs de Google/Anthropic por usuario;
cobrar antes de tener demanda es fricción sin ingreso.
**Descartado:** ads (contra la marca), pago único (no cubre coste recurrente de APIs).

### D4 · Plantillas por opt-in con recompensa (2026-05-31)
**Decisión:** el usuario decide por viaje si su itinerario (anonimizado) puede
publicarse en `/explore`; recompensa: 15→50 lugares + 1 mes Pro al publicarse.
**Por qué:** contenido para adquisición sin apropiarse de datos; el opt-in explícito
exige además cláusula en TOS (licencia no exclusiva, mundial, perpetua).
**Descartado:** minar todos los viajes por defecto (inaceptable en privacidad).

### D5 · Gamificación en 3 fases, la 3 aparcada (2026-05-31)
**Decisión:** F1 badges+niveles+XP+Pro temporal; F2 photo spots compartidos;
F3 (streaks/leaderboards/tienda de puntos) **solo con 100+ usuarios activos**.
**Por qué:** F1/F2 refuerzan uso y contenido; F3 sin masa social es un cementerio.

### D6 · Rol lector = ver + desear + opinar (2026-07-31)
**Decisión:** viewer ve todo, añade a wishlist, vota y comenta. Nada más — y la UI
no le muestra lo que no puede hacer. Invitar/expulsar = owner/admin (ni editores).
**Por qué:** petición explícita del fundador; opinar no muta el plan.
**Descartado:** ocultar también votos/comentarios al lector (matarían lo social del grupo).

### D7 · El presupuesto es personal (2026-07-31)
**Decisión:** el presupuesto del viaje se consume con **mi gasto** (personal + mi parte
de compartidos); toggle "Mi gasto | Viaje entero" para la foto de grupo.
**Por qué:** un hotel de 200€ ÷2 debe descontar 100€, no 200€ — cada uno lleva su bolsillo.

## Modelo de datos y dominio

### D8 · Wishlist = places con `trip_day_id NULL` (2026-05)
**Por qué:** cero tablas nuevas; la IA la recibe para no repetir sugerencias; asignar a
día es un UPDATE. Consecuencia tardía: la excepción RLS de la migración 034.

### D9 · Hospedaje en tabla propia con lógica multi-ciudad (2026-05)
**Decisión:** `accommodations` separada; cada día resuelve su estancia; el **hotel del
día = donde duermes esa noche** (`getNightStayForDay`, Ronda J) — en un día de
transición: checkout de A por la mañana, check-in de B por la tarde.
**Por qué:** el bug real: "salgo de un hotel y la app dice que duermo en él".

### D10 · Transporte público partido: Bus / Tren-Metro / Shinkansen (2026-07 → 08)
**Decisión:** `TRANSIT` (bus), `TRANSIT_RAIL` (metro/tren) por `transit_mode` de
Google; `SHINKANSEN` como modo de tramo propio (ruta = transit rail; aproximación a
220 km/h + 15 espera + rodeo 1.15).
**Por qué:** "Bus/Metro" mezclado enrutaba mal en Japón; y el tier de tren convencional
estimaba Tokio→Hiroshima en ~12h cuando el Nozomi tarda 3h50.

### D11 · Modos y duraciones de tramo persistentes y de fuente única (2026-07-28)
**Decisión:** `places.next_mode` persiste el modo del tramo saliente; `segmentModes` y
`segmentDurations` viven una sola vez en `TripDetailView`; al cambiar modo se invalida
la duración real vieja.
**Por qué:** los modos se perdían al recargar; y cada pantalla con su copia produjo
"2h25 aquí, 35min allá" en el mismo tramo.

### D12 · Estancia por lugar: manual > IA cacheada > categoría (2026-07-29)
**Decisión:** `duration_min` + `duration_source`; imputación automática con Haiku al
abrir el viaje y al añadir lugar; caché global `place_dwell` por `google_place_id`
compartida **entre usuarios**; defaults por categoría como red (transporte 5,
aeropuerto 45 por heurística de nombre, atracción 45).
**Por qué:** el fundador: "dos tiempos: llegada y estancia… hay que inferirla… y que
quede en caché para no gastar en cada iteración y entre usuarios". Google no expone
el "tiempo típico" por API.
**Descartado:** solo defaults de categoría (90min para un templete era absurdo);
inferir en cada render (coste).

## Diseño

### D13 · Playfair (serif) SE QUEDA (2026-07-13)
**Decisión:** mantener la display serif pese a ser el cliché "hecho con IA".
**Por qué:** decisión de gusto del fundador tras ver 3 alternativas sans en un
comparador visual. La regla derivada: que el serif se vea intencional exige disciplina
en todo lo demás (superficies, color).
**Descartado:** Bricolage Grotesque, Hanken Grotesk, DM Sans.

### D14 · Superficies sólidas, coral disciplinado (2026-07-13)
**Decisión:** sheets/fichas de contenido opacos (nada de cristal con blur); coral solo
para acción principal y estado activo; cristal solo en chips flotantes.
**Por qué:** el cristal sobre el mapa se veía "lavado"; el coral en 78 sitios dejaba de
resaltar. Refuerzo posterior: las opacidades /96 y /97 eran **clases fantasma** que
Tailwind nunca generó — el "cristal" era transparencia accidental.

### D15 · Ficha del lugar con pestañas estilo Wanderlog (2026-07-28)
**Decisión:** Acerca de / Fotos / Reseñas; foto en miniatura junto al nombre; info
primero. Verificada en headless antes de portar (patrón debug-page).

### D16 · La maleta 旅 como sistema de carga (2026-07-12)
**Decisión:** TabiLoader SVG animado (rebote + voltereta 'tumble') en splash, login,
IA y botones (`Button loading`); prohibidos los spinners genéricos en flujos de marca.

## Ingeniería (lecciones con rango de decisión)

### D17 · Estado compartido = fuente única en TripDetailView
Tras el **bucle infinito** del mapa móvil (lambdas/objetos inline en deps de efectos →
congelado total): callbacks a refs en capas del mapa, `useCallback`/constantes para
todo lo que baja al subárbol, y cada dato compartido (items, modos, duraciones, stays,
flights, optimizador) vive una sola vez.

### D18 · Nada de estado local espejo de props en tarjetas
El editor de estancia "no guardaba": el chip vivía en estado local y el padre lo
pisaba. Patrón obligatorio: parchear `items` en el padre (como `onExpenseChange`).

### D19 · Errores de server actions legibles
`throw error` de PostgREST cruza el límite de la action como dump ilegible; siempre
`throw new Error(error.message)`. PostgREST además responde "éxito, 0 filas" cuando
RLS filtra un UPDATE/DELETE — el optimismo de UI debe contar con ello.
**Ronda S4:** en producción Next sanitiza los errores lanzados por una server action (el
cliente ve "An error occurred in the Server Components render… digest"), así que el
`throw` solo sirve en dev. Las acciones de guardado de coste/reserva devuelven
`{ ok: true, data } | { ok: false, error }` (`lib/actions/result.ts`) y la UI muestra
`res.error` en el toast tras revertir el optimismo.
**Ronda S6:** las actions del viaje (places, wishlist, flights, accommodations, overrides
de día) NO llaman a `revalidatePath`: la UI es la fuente optimista; revalidar hace que la
respuesta de la action incluya el re-render completo de la página en el servidor. Solo se
revalida donde hay redirect o la pantalla se recarga desde el servidor (crear/clonar/
borrar viaje, ajustes, plantillas). `createPlace` responde tras el insert; XP, insignias y
plantilla van en `afterPlaceCreated`, que el cliente lanza sin esperar. Por el mismo
motivo `next.config.js` fija `staleTimes.dynamic = 0` (si no, volver al viaje en 30 s
mostraría la página anterior del router cache).

### D20 · Cuidado con los unions copiados (2026-08-03)
`RouteMode`, `Mode` y casts inline duplican el union `TravelMode` y **tsc no avisa** si
quedan incompletos al ampliarlo. Al tocar `TravelMode`: grep obligatorio de las copias.

### D21 · Verificación visual pre-deploy en pantallas auth-gated
Patrón fijo: `app/debug-*/page.tsx` temporal + bypass de middleware + navegador
headless (browse) + borrar todo antes de commitear. Ha cazado bugs reales antes de
producción (doble nudge del mapa, picker desbordado, panel transparente).

### D22 · Caches compartidas para coste de APIs
`route_cache` (rutas no-transit, permanente), `place_hours` (30 días), `place_dwell`
(estancias IA, global), memos en proceso, caché cliente con TTL corto para transit.
Regla: lo que pagó un usuario no se re-paga — ni por él ni por otros.

## Producto (continuación)

### D23 · Atajo "Ir al hotel" al insertar paradas (2026-08-03, Ronda K)
**Decisión:** el formulario "+ agregar aquí" ofrece una fila de un tap — "Ir al hotel ·
{nombre}" (icono BedDouble) — que inserta el **hotel de la noche** (D9,
`getNightStayForDay`) como parada en esa posición exacta, con sus coordenadas.
**Por qué:** volver al hotel a media jornada (dejar maletas, descansar) es un movimiento
constante del viaje real, y buscarlo a mano cada vez era fricción pura.
**Descartado:** emoji 🏨 como icono (choca con la prohibición de emojis-como-iconos,
D14/[[Diseno-UX-UI]]); limitarlo al final del día (el botón "Volver al hotel" ya cubría
solo ese caso).

### D24 · Invitaciones que abren la APK + perfiles visibles entre compañeros de viaje (2026-08-05, Ronda L)
**Decisión:** los enlaces de invitación (`/invite/token`, QR y email) abren la APK
directamente vía **App Links verificados de Android**: `assetlinks.json` publicado con
la huella SHA-256 del certificado de firma, intent-filter `https` con `autoVerify` en
el manifest, y un handler `appUrlOpen` que navega el WebView a la ruta recibida. Además,
"Mis viajes" del invitado lista los viajes compartidos (unión propios + colaboraciones
aceptadas, badge "Compartido"), y la migración 035 añade la política
`users_select_shared`: el perfil (nombre/avatar) es legible **solo entre miembros de un
mismo viaje**, vía función SECURITY DEFINER `shares_trip_with` (patrón anti-recursión
de la 003).
**Por qué:** probar la invitación real destapó tres roturas encadenadas: el enlace abría
el navegador y no la app; el invitado aceptaba y su lista salía vacía (la query filtraba
solo `owner_id`); y todo nombre ajeno salía "Usuario" porque `users_own` (001) solo
permite leer tu propia fila — el propietario incluso se pintaba con el título del viaje
como nombre.
**Descartado:** abrir perfiles a cualquier usuario autenticado (privacidad: solo
compañeros de viaje); resolver nombres con service-role desde el servidor (agujero de
RLS innecesario habiendo política declarativa).

### D25 · Ronda M: pulido móvil con gate visual pre-deploy (2026-08-06)
**Decisión:** ocho mejoras de la experiencia móvil, aprobadas UNA A UNA por el fundador
con un flujo nuevo: mockup en artifact → implementación → capturas reales de la
verificación headless en el MISMO artifact → OK explícito → push/deploy. Las ocho:
Modo Hoy en vivo (tarjetas Ahora/Siguiente unificadas con el motor de tiempos),
marcadores del mapa con foto (badge numérico conserva el color por día), vista previa
de un toque en marcadores (móvil; la ficha rica queda a un segundo toque), portada
inmersiva del dashboard (hero a sangre + cuenta atrás + filas compactas), portadas de
día en el itinerario (foto del ⭐ o degradado del color del día + chips del motor),
anillo de presupuesto (coral <80% / ámbar 80-100% / rojo >100%, el sobregasto se dice),
deseos en mosaico (foto 4/3, estancia de la caché IA, "+ Añadir a un día" solo
editores) y personas con cara (facepile "Sois N ÷N", roles explicados, invitar como
tarjetas).
**Por qué:** tras Sleek (descartado por ser de pago), el fundador pidió dos reglas de
proceso que quedan fijas: "siempre que propongas algo muéstralo" (mockup primero) y
"quiero verlo antes del despliegue" (captura real antes del push). El gate cazó valor
real en el camino: el texto del rol Lector estaba desactualizado, un `capitalize` de
Tailwind rompía fechas y títulos, y un viaje activo mostraba "En curso" y "Hoy" a la vez.
**Descartado:** Sleek.design (pago); nota social en deseos ("X añadió…" — places no
guarda autor, habría exigido migración; aparcada); colapso sticky de las portadas de
día (no existía sticky previo y el bloqueo de orden del scroll no se toca); km reales
en los chips de día (el motor calcula minutos — mostrar tiempo es más honesto que
inventar un segundo cálculo).

### D26 · Ronda N: móvil = mapa + sheet, como Wanderlog (2026-08-10 → 08-11)
**Decisión:** el móvil abandona el modelo de pestañas-que-se-destruyen. Primero el FIX
(Itinerario y Mapa quedan montados y se alternan por visibilidad, con scroll
guardado/restaurado); luego el sheet del mapa a dos alturas (medio con chips de día y
tarjetas / colapsado como barra-resumen del motor) con Optimizar/GPS como pills
flotantes; tarjetas grandes estilo Wanderlog (foto 72px, acciones Visitado/Nota/Coste,
conector con distancia y "Ver ruta"); mini-ficha rica (descripción, horario de hoy,
Visitado accionable); y pestañas Itinerario/Hoy/Deseos/Gastos DENTRO del sheet con el
mapa siempre detrás. La referencia fue un screen-recording real de Wanderlog Android
del fundador (frames extraídos con ffmpeg) — no se le pidieron credenciales: capturas
propias > ingeniería inversa con cuenta ajena.
**Por qué:** el bug real "vuelvo del mapa y estoy al inicio del día" era desmontaje de
DOM (`key={activeSection}` + AnimatePresence); y el fundador: "me gusta el estilo de
Wanderlog y no lo uso porque se queda trabado — por eso estoy creando Tabi".
**Descartado:** tercer nivel de altura del sheet (86% no aportaba sobre el medio con
scroll); quitar ya el nav inferior (se decidirá con uso real).

### D27 · Rondas O y P: gastos por persona y el mapa de verdad (2026-08-11)
**Decisión (O):** cada gasto sabe de quién es (`paid_by`, NULL = dueño) y cada
colaborador lleva SU presupuesto (`trip_member_budgets`, migración 036). "Mi gasto"
mide contra tu fila; "Viaje entero" = total + desglose por persona con barras; el
anillo grupal solo aparece si TODOS definieron presupuesto (sumar a medias mentiría).
Selector "Es un gasto de…" con avatares en los editores de coste. De paso cayó un bug
real: todo gasto personal de un colaborador contaba al viewer. Límite documentado: los
compartidos pesan igual a todos (el esquema guarda cuántos reparten, no quiénes).
**Decisión (P):** tras comparar dos vídeos reales (Wanderlog vs Tabi, "una puta
mierda"): ruta gruesa continua del color del día (reversible por constante),
navegación de puntos con flechas ‹ ›/swipe en la previa, mapa→itinerario aterriza en
la tarjeta que mirabas (resaltada), carrusel de fotos aislado del gesto de cambiar
punto, TODO Places en español (language es), y la previa jamás sobre el sheet (era una
carrera de animación de ~300ms). Los marcadores con foto NO se tocaron (orden
explícita del fundador).
**Descartado (P):** círculos numerados estilo Wanderlog en vez de fotos (el fundador
los quiere con foto); estilo de mapa silenciado sin POIs de Google (propuesto, no
aprobado — puede volver).

### D28 · Ronda Q: investigación profunda de Wanderlog → 8 mejoras (2026-08-11)
**Decisión:** análisis legítimo de Wanderlog — patrones y números, jamás su código
(propietario): 27 frames de dos vídeos reales del fundador + medidas del DOM público
con headless (tipografía Source Sans 16-18px poco bold, primario #F75940 casi idéntico
a nuestro coral, pills r20-24). El hallazgo clave: **no era el diseño, era la escala**
— su texto es grande y calmado, el nuestro estaba comprimido y todo en bold. Las 8
aprobadas: escala móvil (nombres 17px, secundarios 13.5/lh1.5, acciones 13/600, bold
solo nombres e importes, pills glass 80%), carrusel con asomo en la mini-ficha,
lightbox de fotos, fila "Abrir en" (Maps/Tripadvisor/Google, deep links gratis),
frase social "La gente suele pasar ~X aquí" (solo con dato real IA/manual, nunca el
default de categoría), reacciones 👍👎 visibles (los votos binarios de la 028 tal
cual — sin inventar un ❤️ que el esquema no modela), resumen IA de reseñas "Aspectos
destacados" en español (Haiku, caché compartida `place_review_summaries` migración
037, patrón D22, TTL 90 días), y "Preguntar a la IA" promocionado a botón con
contexto de día (el panel place-guide existente — no hay chat libre y no se
construyó).
**Por qué:** el fundador pidió "investiga más para no hacer este pequeño cambio nada
más" tras la propuesta inicial de solo-tipografía; y antes había preguntado por
"extraer el front" de Wanderlog — la respuesta fija: copiar patrones es legítimo,
copiar código no (y además es inútil: bundle minificado de otro stack).
**Descartado:** pestaña "Reservar" con opciones de reserva (afiliados — futuro con
tracción); "Mencionado en artículos" (requiere índice editorial propio); chat IA libre
(feature grande aparte, no pedida).

### D29 · Ronda R: lista para Japón (2026-08-11)
**Decisión:** preparar la app para el viaje real de noviembre. (R1) OFFLINE: service
worker artesanal (el next-pwa previo estaba ROTO y era peligroso — precache de un
build viejo y CacheFirst de 24h sobre TODA la REST de Supabase; reemplazado con purga
por lista blanca) + snapshot IndexedDB del viaje + banner ámbar y degradación elegante;
escrituras offline fuera de alcance v1. (R2) AVISOS del día con notificaciones locales
("toca salir hacia X", "X cierra a las Y"), solo hoy + solo con En vivo + toggle
propio; límite honesto: sin push server, si Android mata la app no hay avisos. (R3)
DOCUMENTOS: vista agregada sobre el trip_attachments que YA existía (025/026),
migración 038 (trip_day_id + doc_type), QR/PDF cacheados para modo avión. (R8) el
parser de emails detecta tipo de transporte (ferry→bus, sin tipo propio). (R5) porqués
de la IA como AÑADIDO bajo la razón determinista, batch por día. (R6) added_by en
deseos + nota social. (R7) reparto por PARTICIPANTES con checkboxes (migración 039,
expense_split_members; gastos viejos = comportamiento anterior). Migraciones 038 y
039 aplicadas.
**Por qué:** "lo que se sufre EN el viaje": metro sin cobertura, horas de salida,
billetes a mano. El fundador aprobó las 8 ("me gustan todos") y pidió acumular en un
deploy único para ahorrar minutos de Actions.
**Descartado/limitado:** R4 mapa silenciado quedó BLOQUEADO en código — el mapa usa
Map IDs de Cloud (vector) y los styles JSON inline no aplican; se estila desde la
consola de Google (acción del fundador, pendiente). Tipo 'ferry' propio (migración
futura si se pide). Filtrado del chip de documentos por día (pulido futuro).

### D30 · Ronda S: reparto de gastos real y trayectos sin conexión (2026-10-08)
**Decisión (G, reparto):** tres modos de reparto explícitos en paradas, hospedaje,
transporte y reservas — **Personal** (lo paga uno, `paid_by`), **Del grupo** (un
total que se divide entre los miembros ACTUALES del viaje, N dinámico; "Entre
algunos" guarda un subconjunto en `expense_split_members`) y **Por persona** (precio
por cabeza: cada participante suma el importe entero; total del viaje = importe × n).
Migración 040 (`split_mode` en las 4 tablas; NULL = comportamiento anterior). Defaults
al crear: transporte y entradas/tours → Por persona; hospedaje y coche → Del grupo;
paradas → Personal. Un mismo `SplitModeSelector` en todos los editores, incluida la
ficha del mapa (que antes convertía cualquier coste en personal del dueño). Tipo
`ferry` propio en Transporte y desglose Vuelos/Shinkansen/Tren/Bus/Ferry/Coche dentro
de la categoría Transporte del presupuesto.
**Por qué:** la captura real del fundador: un vuelo de 910 € contaba solo al dueño y
"Del grupo" lo habría dividido ÷3 — ninguno de los dos es lo que pasa con un billete
("los vuelos tienen que sumarse a cada uno igual"). Además `split_count` se congelaba
al guardar (÷2 para siempre aunque entrara un tercero) y el sheet guardaba filas de
participantes para todos por defecto, lo que también congelaba el reparto.
**Decisión (F5, trayectos):** Directions ya devolvía línea, sentido (`headsign`),
paradas, horas y tarifa; ahora se parsea la tarifa y el color de línea, los pasos de
transit viven UNA vez en `TripDetailView` (`segmentRoutes`; antes solo en escritorio,
en móvil ni llegaban) y cada ruta calculada se guarda en IndexedDB (`segment-routes`,
BD `tabi-offline` v2) con `savedAt` y etiqueta de frescura ("orientativo"). Tarjeta
"Trayectos del viaje · sin conexión" en Transporte con "Guardar los que faltan"
(pasa por la cuota `maps`). TTL de transit en localStorage 10 min → 24 h.
**Proceso:** "planear y testear con Fable, construir con Sonnet": specs cerradas en
scratchpad, agentes Sonnet para código y mockups, verificación independiente (tsc,
vitest, capturas) antes de reportar. Inspiración legítima: patrones de BeJapón (modo
Enseñar, traducir, trayectos con sentido y tarifa, gasto rápido); se aprobaron G y F5.
**Descartado/limitado:** andén (Google no lo da); solo la salida que devolvió Google
(no lista de próximas); "Apuntar en gastos" espera a F6; F1 (nombre local + Enseñar),
F2 (Traducir) y F6 (gasto rápido) quedan como mockups aprobables en el artifact de la
Ronda S.
