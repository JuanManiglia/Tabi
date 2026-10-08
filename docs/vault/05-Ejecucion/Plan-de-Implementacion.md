---
title: Plan de Implementación
type: ejecucion
status: vivo
created: 2026-08-03
tags: [tabi, plan, roadmap]
---

# Plan de Implementación

> [!success] Dónde estamos
> Todo lo planificado hasta la fecha está **construido, desplegado y verificado**
> (CI en verde, validación del fundador en dispositivo real). Lo que queda es cola
> priorizada, no deuda.

## Crónica de fases completadas

| Fase | Contenido | Cuándo |
|---|---|---|
| MVP | Trips/días/paradas, mapa, IA de itinerarios, hospedaje, vuelos, wishlist, colaboradores, dark mode | may-jun 2026 |
| P0 Wanderlog | Paridad visual/funcional núcleo + APK Capacitor + `/launch` | jun-jul 2026 |
| Sprint jul-28 | Plan buscador+tiempos+prioridad (W1-W5): overlay de búsqueda, duraciones por categoría, fin de día, ⭐+sugeridor, IA duraciones, teclado APK. + fixes: **bucle infinito** del mapa y mapa invisible | 2026-07-28 |
| Rondas C1-C5+C3b+C4b | Centrado del mapa, modos persistentes, inicio del día + resumen honesto, fotos auto-reparables, sincronía de pestañas, tiempo aprox por modo, fotos rotas | 2026-07-28 |
| Rondas D-E | Dos tiempos (llegada+estancia editable), imputación IA con `place_dwell`, **GPS en vivo**, fix ficha→items | 2026-07-29 |
| Rondas F-H2 | Optimizar en el sheet, gastos de hospedaje/transporte/reservas con reparto, edición desde tarjeta, presupuesto personal | 2026-07-31 |
| Ronda I | Rol lector: gating de UI en ~25 componentes + auditoría RLS + migración 034 | 2026-07-31 → 08-01 |
| Rondas J-K | Shinkansen (sección + **modo de tramo** con velocidad real), día de cambio de hotel, "Ir al hotel", picker con scroll | 2026-08-01 → 08-03 |
| Ronda L | Invitaciones que abren la APK (**App Links** verificados + assetlinks con huella real), viajes compartidos en "Mis viajes", perfiles visibles entre miembros (migración 035) | 2026-08-05 |
| Ronda M | **8 mejoras móviles aprobadas una a una con mockup + captura pre-deploy**: Modo Hoy en vivo, marcadores con foto, vista previa de un toque, portada inmersiva, portadas de día, anillo de presupuesto, deseos en mosaico, personas con cara | 2026-08-06 |
| Ronda N | **Móvil = mapa + sheet estilo Wanderlog** (referencia: vídeo real del fundador): FIX de secciones desmontadas (scroll/estado conservados), sheet a dos alturas, tarjetas grandes con acciones, mini-ficha rica, pestañas del viaje dentro del sheet | 2026-08-10 → 08-11 |
| Ronda O | **Gastos por persona** (migración 036): paid_by + presupuesto individual por colaborador, desglose "Por persona", selector "Es un gasto de…" con avatares; bug real corregido (los personales ajenos contaban al viewer) | 2026-08-11 |
| Ronda P | **El mapa de verdad** (comparativa con vídeos reales): ruta gruesa color del día, flechas/swipe entre puntos en la previa, aterrizaje mapa→itinerario en la tarjeta vista, gestos del carrusel aislados, Places en español, previa nunca sobre el sheet | 2026-08-11 |
| Ronda Q | **Investigación profunda de Wanderlog** (27 frames + DOM medido) → escala tipográfica móvil, asomo en la previa, lightbox, "Abrir en", frase social de estancia, reacciones 👍👎, resumen IA de reseñas (migración 037, caché compartida), "Preguntar a la IA" con contexto | 2026-08-11 |
| Ronda R | **Lista para Japón**: modo offline (SW artesanal + snapshot IndexedDB; reemplazó un next-pwa roto que cacheaba Supabase 24h), avisos del día, sección Documentos (migración 038), transporte por email, porqués IA, autor de deseos + reparto por participantes (migración 039). R4 mapa silenciado = consola de Google (pendiente del fundador) | 2026-08-11 |
| Ronda S | **Reparto de gastos real + trayectos sin conexión** (D30): modos Personal / Del grupo (÷N dinámico, "Entre algunos") / Por persona (precio por cabeza, migración 040 `split_mode`), mismo editor en paradas/hospedaje/transporte/reservas y ficha del mapa; tipo ferry y desglose de transporte en el presupuesto; F5: tarifa y sentido de Google, trayectos guardados en IndexedDB, tarjeta "Trayectos del viaje · sin conexión". Mockups de F1/F2/F6 pendientes de aprobar. Método nuevo: Fable planifica y verifica, Sonnet construye | 2026-10-08 |

Método de trabajo que funcionó: **diseño con grill → specs por rondas → agente ejecutor
supervisado** (commit+deploy+informe por ronda, verificación visual pre-deploy,
verificación independiente en git/CI antes de reportar al fundador). Desde la Ronda M,
además: **gate visual pre-deploy** — toda propuesta se enseña como mockup en un
artifact, y lo implementado se enseña con capturas reales ANTES del push; nada se
despliega sin OK explícito del fundador.

## Cola priorizada

### Ahora (antes/durante el viaje de noviembre)
1. **Rodaje de campo — Japón nov 2026** *(definition of done: un día completo guiado
   solo por Modo Hoy + GPS en vivo sin abrir otra app)*. Los fallos de terreno definen rondas.
2. Ronda S pendiente de aprobar: F1 nombre local + modo Enseñar, F2 Traducir, F6 gasto
   rápido + presupuesto diario + conversor (mockups en el artifact de la Ronda S).

### Después (con las señales acordadas)
3. **Gamificación F1** (badges/niveles/XP/Pro temporal) → F2 photo spots ampliados.
4. **Monetización dura**: enforcement de cuotas free + Stripe *(gate: ~10-20 early
   adopters pidiendo Pro)* + términos legales del opt-in de plantillas.
5. **B2B Agencia**: plantillas con branding *(gate: primera agencia interesada)*.
6. **iOS** por Capacitor *(gate: Mac + cuenta developer)*.

### Aparcado con criterio (no antes de sus gates)
- **React Native / turn-by-turn con voz** *(gate: ~500+ usuarios activos)* — mientras,
  "Abrir en Google Maps" cubre el tramo final.
- **Senderismo** (rutas por IA v1; routing real de trails = infra OSM/Wikiloc, fase 2).
- **OAuth Gmail** (premium v2; requiere revisión de Google).
- **Gamificación F3** (streaks/leaderboards) *(gate: 100+ usuarios activos)*.
- Web push, Sentry, split de MapPanel, swipe-preview con gesto del sistema.

## Dependencias operativas

- Migraciones: se aplican a mano en Supabase y se registran en el repo (usuario = DBA).
- APK: se recompila **solo** al tocar config nativa (`gradlew assembleRelease` +
  firma vía Android Studio); el resto se auto-actualiza desde Vercel.
- El npm local del equipo no instala paquetes ([[Riesgos]]) — features sin deps nuevas.
