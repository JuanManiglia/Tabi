---
title: TRD Tabi 2.0
type: trd
status: borrador
created: 2026-12-07
tags: [tabi, v2, trd, expo]
---

# TRD Tabi 2.0 — base técnica

> [!note] Alcance
> Especificación de la fase 0 de [[Plan-v2]]: cómo se monta la app nativa sobre lo
> que ya existe. Las decisiones de producto están en el plan; aquí solo el cómo.
> Estado: borrador. Lo marcado "por validar" no está probado todavía.

## Estructura del repositorio

Un solo repo. La app nativa vive en `mobile/` con su propio `package.json` y
`node_modules`; no hay workspaces de npm.

```
/                 web Next.js (landing, plantillas, guías, escritorio, server actions)
/lib/trips/*      motor puro compartido (cronograma, presupuesto, comparar…)
/mobile/          app Expo (React Native), importa el motor de /lib sin copiarlo
/supabase/        migraciones, una sola base para web y app
```

- `mobile/` queda fuera de `tsconfig.json`, ESLint, vitest y del deploy de Vercel
  (`.vercelignore`).
- El motor se importa desde `mobile/` por alias. Regla: un módulo del motor no
  puede importar en tiempo de ejecución nada de `next/*`, `@/lib/supabase/server`
  ni del DOM. Si necesita un tipo o una constante de un módulo de servidor, ese
  tipo se extrae a un archivo puro y el original lo reexporta.

## Datos: local primero

**Problema que resuelve:** la 1.x espera al servidor (SSR + auth) en cada apertura y
por eso tarda en abrir; sin cobertura, se queda en blanco.

**Diseño:**
1. La app guarda cada viaje completo en una base local (SQLite) en el dispositivo.
2. Al abrir, pinta desde la base local sin esperar red.
3. En segundo plano pide los cambios a Supabase y actualiza la pantalla.
4. Con red, se suscribe a Realtime del viaje abierto.
5. Las escrituras se aplican primero en local y se encolan; la cola se vacía al
   recuperar red. Conflictos: gana el último cambio (`updated_at`), con
   `trip_day_snapshots` (migración 043) como red de seguridad por día.

**Qué se sincroniza:** días, paradas, alojamientos, transportes, reservas,
adjuntos (el archivo, no solo la URL firmada), fichas de la base de conocimiento de
las paradas del viaje, rutas ya calculadas y previsión del tiempo.

**Por validar:** librería de sincronización. Candidatos: cola propia sobre
`expo-sqlite` (más control, más código) o un motor de sincronización para Supabase
ya hecho. Se decide con una prueba corta antes de construir pantallas.

## Sesión

Supabase Auth con el almacenamiento seguro del dispositivo. La sesión se lee en
local al arrancar; no se bloquea el arranque esperando a refrescar el token.

## Cambios de servidor

| Cambio | Motivo | Estado |
|---|---|---|
| `places.visited_at`, `places.visited_by` (migración 044) | "Visitado" pasa a ser estado del viaje y viaja por Realtime | Escrita, sin aplicar |
| Foto del lugar resuelta en servidor al crear la parada | Hoy cada cliente la rellena después; a otros miembros a veces no les llegaba | Pendiente |
| Tabla de fichas de lugar (base de conocimiento) | Sustituye a `place-guide`, cuya caché vive en memoria del servidor | Pendiente de diseño |
| Horario efectivo de visita por lugar | El cronograma debe usar el cierre del pabellón, no el del recinto | Va dentro de la ficha |
| Tokens de dispositivo y envío de avisos push | Modo guía y avisos del clima | Pendiente |
| Buzón de reenvío de correo por usuario | Entradas por reenvío | Pendiente; necesita proveedor de correo entrante |

La 1.x puede adoptar la 044 con un cambio pequeño (leer y escribir `visited_at`
además del `localStorage`), lo que arregla hoy la sincronización de "visitado" sin
esperar a la app nueva.

## Mapa y rutas

- Mapa nativo en la pestaña Mapa; en la ficha, un mapa pequeño estático.
- "Cómo llegar" abre Google Maps con origen y destino por enlace universal; no se
  dibuja la ruta de transporte público dentro de la app cuando la API no la da.
- Zonas por ciudad y márgenes de trayecto: datos del pack de destino.

## Pack de destino

Datos versionados, no código: platos típicos y región, zonas por ciudad, márgenes de
transporte, artículos de etiqueta, tareas de "Antes del viaje" con su antelación y
fecha de revisión. Formato y ubicación por decidir (tablas en Supabase o JSON
servido y cacheado); la app debe poder funcionar sin pack para destinos no cubiertos.

## Pruebas

- El motor conserva sus tests en vitest en la raíz (126 hoy).
- La app nativa: tests de la capa de sincronización y de la cola de escrituras, que
  es donde está el riesgo. Pantallas, por revisión en dispositivo.
- Simulación de ubicación para probar Hoy, avisos y modo guía sin viajar.

## Riesgos conocidos

- **Paridad:** hasta acabar la fase 1 la app nueva hace menos que la actual.
- **Sincronización sin conexión:** es la pieza más delicada y la que más fallos
  silenciosos produce; por eso se valida antes que cualquier pantalla.
- **Datos de transporte de Google en Japón:** incompletos; el diseño asume que no
  mejoran.
- **Publicación en tiendas:** permisos de ubicación y avisos pasan revisión; la
  ubicación en segundo plano se ha dejado fuera a propósito.
