---
title: Glosario
type: referencia
status: vivo
created: 2026-08-03
tags: [tabi, glosario]
---

# Glosario

| Término | Significado en Tabi |
|---|---|
| **Parada** (place) | Un sitio del itinerario, asignado a un día. 11 categorías (atracción, comida, transporte…). |
| **Wishlist / Lista de deseos** | Paradas sin día (`trip_day_id NULL`). El rol lector puede añadir aquí. |
| **Tramo** (segment) | El trayecto entre dos paradas consecutivas. Clave `${fromId}-${toId}`. |
| **Modo de tramo** | Cómo se recorre un tramo: a pie, bici, bus, tren/metro, **shinkansen**, coche. Persistido en `places.next_mode` (el de la parada origen). |
| **Estancia** (dwell) | Minutos que pasas en una parada. Fuentes: manual > IA (cacheada) > default de categoría. Ver [[Motor-de-Tiempos]]. |
| **Llegada estimada** | Hora "~HH:MM" calculada encadenando inicio del día + estancias + tramos. |
| **Ancla** | La parada desde la que se encadena el cronograma (primera con hora fija; en vivo, la primera sin visitar). |
| **Modo en vivo** | El día de HOY: el cronograma se ancla a la hora actual (y al GPS si está activo) y recalcula al marcar visitado. |
| **⭐ Imprescindible** (starred) | Parada protegida: el sugeridor jamás propone saltarla. |
| **Sugeridor de saltos** | Motor determinista que detecta "no cabe / llegas tras el cierre" y propone qué paradas no-⭐ saltar. |
| **"No cabe hoy"** | La llegada estimada supera el fin del día (configurable por viaje y por día). |
| **Hotel del día** | Donde **duermes esa noche** (no del que sales). En día de transición: checkout por la mañana, check-in por la tarde. |
| **Sheet** | Panel deslizante inferior del mapa móvil con la lista del día. |
| **Ficha** | Panel de detalle de un lugar (pestañas Acerca de / Fotos / Reseñas). |
| **Modo Hoy** | Sección compañero-de-ruta cuando el viaje está en curso. |
| **Reparto** (÷N) | División de un gasto entre personas del viaje; "mi parte" = coste/N. |
| **Backfill** | Auto-reparación al abrir el viaje: coordenadas, fotos o estancias que faltan se completan solas (con guard de 2h). |
| **Clase fantasma** | Clase Tailwind usada en el código que el compilador nunca generó (p.ej. `bg-surface/96`) — no aplica ningún estilo. |
| **Fuente única** | Doctrina: cada estado compartido vive una sola vez en `TripDetailView`. |
| **RLS** | Row-Level Security de Supabase; funciones `is_trip_owner/editor/collaborator/admin`. |
| **Rondas** (W, C, D…) | Bloques de trabajo con commit+deploy+informe propios, ejecutados por agente supervisado. Ver [[Plan-de-Implementacion]]. |
| **旅 (tabi)** | "Viaje" en japonés. La etiqueta de la maleta del logo y del loader animado. |
