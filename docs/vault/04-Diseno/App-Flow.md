---
title: App Flow — Flujos de Usuario
type: diseno
status: vivo
created: 2026-08-03
tags: [tabi, flujos, ux]
---

# App Flow

## Arranque (APK)

```mermaid
flowchart LR
  A[Icono APK] --> B[Splash nativo\nimagen fija] --> C["/launch\nmaleta animada 旅"]
  C --> D{¿Sesión?}
  D -- sí --> E[/trips]
  D -- no --> F[/login → Google OAuth\nvía Custom Tabs] --> E
  E --> G{¿Viaje en curso?}
  G -- sí --> H[Modo Hoy]
  G -- no --> I[Itinerario]
```

## Planificar un día

```mermaid
flowchart TD
  A[Itinerario · día N] --> B["+ agregar aquí"]
  B --> C{Atajo}
  C -- "Ir al hotel 🛏" --> D[Inserta hotel de la noche]
  C -- buscar lugar --> E[Autocomplete → crea parada]
  E --> F[IA imputa estancia\ncache place_dwell]
  D & F --> G[estimateArrivals recalcula]
  G --> H{¿Avisos?}
  H -- "No cabe / cierra antes" --> I[Sugeridor: salta no-⭐\nA deseos · Otro día · Ignorar]
  H -- ok --> J[Día listo]
  I --> J
  J --> K[Optimizar ruta ↩ Deshacer\nitinerario o sheet del mapa]
```

## El día del viaje (en vivo)

```mermaid
flowchart TD
  A[Hoy] --> B[Cronograma ancla = hora actual]
  B --> C{GPS 📍 activo?}
  C -- sí --> D["Primera parada: +trayecto desde tu posición\n(~aprox → ruta real del tramo)"]
  C -- no --> B2[Asume que estás en la parada]
  D & B2 --> E[Marcar visitado ✓]
  E --> F[Recalcula desde la siguiente\nevento tabi:visited-change]
  F --> G{"¿Llegas tras el cierre?"}
  G -- sí --> H[Aviso rojo + sugerencia de salto]
  G -- no --> I[Sigue el día]
  I --> J[Cómo llegar → GPS/parada previa\no Abrir en Google Maps]
```

## Colaboración por rol

```mermaid
flowchart LR
  O[Owner] -->|enlace /invite/token| N[Invitado]
  N --> R{Rol}
  R -- editor --> E[Planifica: paradas, tiempos,\ngastos, optimizar, IA]
  R -- viewer --> V["Ve todo · Añade a deseos\n· Vota 👍👎 · Comenta\n(badge Solo lectura)"]
  O & A2[Admin] --> M[Invitar / expulsar]
  E -.->|Realtime| Todos
```

## Matriz de estados y errores (los importantes)

| Situación | Comportamiento |
|---|---|
| Sin ruta calculada para un tramo | Conector muestra "~X min" aproximado por modo (itálico) |
| Cambio de modo de tramo | Real viejo invalidado → "~" del modo nuevo al instante |
| Foto de Google caducada | 1 reintento por sesión → foto nueva o icono limpio (nunca strip roto) |
| Parada sin coordenadas / migración faltante | Backfill con guard 2h / aviso nombrando la migración |
| Permiso GPS denegado | Toast claro; el chip nunca bloquea; cronograma sigue sin GPS |
| Acción de viewer filtrada por RLS | No ocurre: la UI no muestra el control (y la BD lo pararía) |
| Quota agotada (maps/ai) | Botón con candado → `/pricing`; el mapa degrada sin crashear |
