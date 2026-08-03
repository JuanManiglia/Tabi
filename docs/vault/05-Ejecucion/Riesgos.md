---
title: Registro de Riesgos
type: ejecucion
status: vivo
created: 2026-08-03
tags: [tabi, riesgos]
---

# Registro de Riesgos

```mermaid
quadrantChart
    title Probabilidad x Impacto
    x-axis "Impacto bajo" --> "Impacto alto"
    y-axis "Prob. baja" --> "Prob. alta"
    quadrant-1 "Vigilar de cerca"
    quadrant-2 "Actuar ya"
    quadrant-3 "Aceptar"
    quadrant-4 "Mitigar barato"
    "Coste APIs sin control": [0.75, 0.55]
    "Deprecación Directions legacy": [0.7, 0.4]
    "Bus factor = 1": [0.85, 0.3]
    "npm local roto": [0.35, 0.9]
    "Regresión en pantalla del mapa": [0.6, 0.35]
    "Copia legal opt-in sin TOS": [0.6, 0.25]
    "Wanderlog se pone rápido": [0.5, 0.2]
```

| # | Riesgo | P×I | Mitigación (estado) |
|---|---|---|---|
| R1 | **Coste de Google/Anthropic escala con usuarios** | Media×Alto | ✅ Cuotas por usuario/tier + caches globales (`route_cache`, `place_hours`, `place_dwell`) + memos + "sin datos" cacheado. Freemium diseñado para cubrirlo ([[TRD]]) |
| R2 | **Google depreca Directions legacy** (la usamos por `transit_mode`) | Media×Alto | ⏳ Vigilar avisos; plan B: Routes v2 filtrando pasos por vehículo. Encapsulado en `app/actions/routes.ts` (un solo sitio) |
| R3 | **Bus factor = 1** (un fundador-dev) | Alta×Medio | ✅ Este vault + [[Decision-Log]] + memoria de agente + informes por ronda hacen retomable el proyecto |
| R4 | **npm local roto** (MITM antivirus/proxy — no instala paquetes) | Alta×Bajo | ✅ Norma "sin deps nuevas" (PostHog/i18n/haptics a mano); Vercel instala bien. Arreglo real pendiente |
| R5 | **Regresiones en la pantalla del mapa** (historial: bucle infinito, mapa invisible) | Media×Alto | ✅ Reglas de oro ([[Arquitectura]]) + refs en capas + verificación visual pre-deploy obligatoria |
| R6 | **Legal del opt-in de plantillas** sin cláusula en TOS | Media×Medio | ⏳ Bloqueante de la fase monetización: TOS/Privacy (Termly/iubenda ~$50/año) antes de publicar `/explore` en serio |
| R7 | **RLS/permisos con huecos** | Baja×Alto | ✅ Auditoría completa Ronda I (12 tablas verificadas) + gating UI por rol + trampa 0-filas documentada |
| R8 | **Distribución APK manual** (sin store) | Media×Bajo | ⏳ Aceptado en beta; Play Store cuando toque (keystore propio de Tabi pendiente — hoy firma con el de WanderShot) |
| R9 | **Wanderlog u otro se pone rápido** | Baja×Medio | Velocidad no es el único foso: español + [[Motor-de-Tiempos]] + reparto de gastos son producto, no CSS |

> [!warning] El único riesgo "actuar ya"
> **R6**: no activar monetización ni promoción de `/explore` sin los términos legales
> del opt-in. Es barato y evita el único problema no-técnico serio.
