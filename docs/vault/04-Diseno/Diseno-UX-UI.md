---
title: Diseño UX/UI
type: diseno
status: vivo
created: 2026-08-03
tags: [tabi, diseno, ui, tokens]
---

# Diseño UX/UI

> [!note] Fuentes de verdad
> `DESIGN.md` (raíz del repo) es el spec visual completo; `PRODUCT.md` el registro de
> personalidad. Este doc resume lo operativo + las decisiones de la era Wanderlog.
> North Star: **"La Sala de Mapas"**. Personalidad: Aventurero · Cálido · Moderno.

## Tokens esenciales

| Token | Valor |
|---|---|
| Coral (marca) | `#FF6B6B` (brand-400) — **solo** acción principal y estado activo |
| Display | **Playfair Display** (serif — decisión del fundador, D13: no re-proponer sans) |
| Body | Inter |
| Superficies | `--surface/-muted/-subtle` claras cálidas; dark = carbón cálido (no gris frío) |
| Easing | `cubic-bezier(0.23,1,0.32,1)` out · spring `(0.34,1.56,0.64,1)` · 150-250ms |
| Press | `scale(0.97)` en todo lo interactivo (`.tap`) + haptics (`tapLight/Medium/Success`) |
| Loader | **TabiLoader** — maleta 旅 animada ('hop' grande, 'tumble' mini). Nunca spinner genérico en flujos de marca |

## Patrones fijados (era Wanderlog, jul-2026)

- **Superficies de contenido SÓLIDAS** — sheets/fichas opacos; cristal solo en chips
  flotantes (D14). Ojo con **clases fantasma**: opacidades fuera de escala Tailwind
  (`/96`) no generan CSS — barrido hecho, regla vigente.
- **Ficha del lugar**: pestañas Acerca de / Fotos / Reseñas; foto miniatura junto al
  nombre; info primero; zoom + prev/next (‹ 4/22 ›).
- **Mapa**: pines planos numerados con color por día; ruta del día enfatizada (casing
  blanco + color), resto atenuado; centrado con nudge (~22vh) para no caer tras el sheet.
- **Dos tiempos por tarjeta**: `🕒 ~14:08 · ⏱ ~15 min` — "~" = estimado, firme = manual.
- **Editores en móvil = bottom sheet portado a `<body>`** (DurationEditor, CostEditor);
  popover anclado solo en desktop. **Prohibido** popover absoluto dentro de tarjetas
  con overflow.
- **Conectores de tramo**: fila sutil "🚶 12 min" entre tarjetas; picker de modos con
  scroll horizontal (6 modos no caben en 390px).
- **`Button` propio** = fuente única de CTAs (variants, sizes, `loading` con maleta).
  Botones de icono y chips mantienen su patrón propio (decisión: no forzarlos).
- **Rol lector**: no ve controles de edición + badge "Solo lectura" (Ronda I).

## Prohibiciones absolutas

- Gradient text, emoji como iconos de producción, eyebrows uppercase en cada sección.
- `transition-all` (siempre lista de propiedades), easing con rebote.
- Más de un color de acento por sección (solo coral).
- Border-left grueso como raya decorativa.
- Spinners genéricos donde exista la maleta.
- Shorthand de opacidad fuera de escala (`color/NN` con N no múltiplo de 5 sin corchetes).

## Verificación visual

Toda UI auth-gated se verifica **antes** de desplegar con el patrón debug-page +
navegador headless (D21): screenshots a 390×844 y 1280×800, medición por
`getBoundingClientRect` cuando el ojo no basta. Ha cazado: doble nudge del mapa,
picker desbordado, panel transparente, foto enana de la galería.
