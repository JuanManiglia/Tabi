---
name: Tabi
description: El cuaderno de viaje digital del grupo — planifica, ejecuta y recuerda viajes en equipo.
colors:
  brand-coral: "#ff6b6b"
  brand-coral-deep: "#fa3333"
  brand-coral-dark: "#c30a0a"
  brand-coral-light: "#ffc5c5"
  brand-coral-subtle: "#fff1f1"
  surface-white: "#ffffff"
  surface-muted: "#fafafa"
  surface-subtle: "#f1ede8"
  ink-primary: "#1a1714"
  ink-muted: "#6b6560"
  ink-faint: "#a09890"
  dark-surface: "#181614"
  dark-surface-muted: "#1e1b18"
  dark-surface-subtle: "#282420"
  dark-ink: "#f2eeе9"
typography:
  display:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "normal"
  headline:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.3
  title:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.04em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.brand-coral}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.brand-coral-deep}"
  button-secondary:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  input-default:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  trip-card:
    backgroundColor: "{colors.surface-white}"
    rounded: "{rounded.lg}"
  bottom-nav:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-faint}"
  bottom-nav-active:
    textColor: "{colors.brand-coral}"
---

# Design System: Tabi

## 1. Overview

**Creative North Star: "La Sala de Mapas"**

Tabi es la sala donde el grupo se sienta a soñar el próximo viaje. Hay mapas desplegados, listas de lugares, anticipación en el aire. El diseño traduce ese estado de ánimo: organizado y emocionante a la vez, con cada pantalla proyectando la ilusión del destino sin perder la claridad funcional que necesita un planificador real.

La paleta es cálida y contenida — coral como el color de un atardecer sobre el Mediterráneo, superficies casi-blancas con un toque de calidez paper, tipografía que alterna entre el serif de titulares de viaje y el sans sistemático de las listas. El movimiento es propositivo: celebra las acciones del usuario sin espectáculo. Cada pantalla debe sentirse como prepararse para algo grande.

Tabi rechaza el look de marketplace transaccional (azul corporativo, grids de precios) de Booking y Airbnb. Rechaza el directorio de reseñas denso de TripAdvisor. Rechaza el exceso de contenido visual sin estructura de Instagram. El diseño sirve al planificador, no a la audiencia.

**Key Characteristics:**
- Warm-neutral surfaces (casi-blancas, no frías) con tipografía serif display solo en títulos de jerarquía superior
- Coral brand (#ff6b6b) reservado para acciones primarias, estados activos y countdowns — nunca decorativo
- Tarjetas de viaje con foto full-bleed y texto blanco superpuesto son la unidad visual definitoria
- Mobile-first: tamaños de toque ≥44px, BottomNav fija con FAB elevado, sin sidebar en móvil
- Motion a 150-400ms con easing [0.4, 0, 0.2, 1] — suave, no rebote
- Dark mode via clase `.dark`, con superficies carbón cálido (no gris frío)

## 2. Colors: La Paleta del Explorador

Una paleta restrained dominada por neutrales cálidos con un único acento coral. El coral aparece en ≤15% de cualquier pantalla — su rareza es su fuerza.

### Primary
- **Coral Vibrante** (#ff6b6b, oklch(69.8% 0.192 25)): El acento principal. Botones primarios, indicador de navegación activo, badges de cuenta regresiva, FAB. Nunca usado como fondo decorativo ni en bloques de texto.
- **Coral Profundo** (#fa3333, oklch(58.2% 0.230 28)): Estado hover del coral primario. Solo aparece en respuesta a interacción.
- **Coral Oscuro** (#c30a0a, oklch(43.2% 0.186 27)): Variant activo/presionado. Texto de error cuando el contexto lo requiere.
- **Coral Suave** (#ffc5c5, oklch(84.9% 0.085 23)): Fondos de chips de estado "en curso", tints de superficies decorativas mínimos.
- **Coral Fantasma** (#fff1f1, oklch(97.1% 0.019 22)): Fondo de badges inline, hover en elementos de lista que referencian acciones de brand.

### Neutral

**Superficies (modo claro)**
- **Blanco Puro** (#ffffff): Tarjetas, inputs, elementos en primer plano.
- **Blanco Cálido** (#fafafa): Background principal del body. Ligeramente más cálido que blanco puro.
- **Pergamino** (#f1ede8, oklch(94.4% 0.009 75)): Tercer nivel de superficie — chips de stats, hover de items de lista, separadores con peso visual.

**Tinta (modo claro)**
- **Carbón Cálido** (#1a1714, oklch(16.5% 0.012 50)): Texto de cuerpo, headings en interfaz.
- **Gris Tostado** (#6b6560, oklch(46.8% 0.012 45)): Texto secundario, labels, meta-info.
- **Gris Arena** (#a09890, oklch(64.9% 0.012 45)): Placeholders, texto terciario, decoración faint.

**Dark mode**: Carbón cálido (#181614) como base, no negro frío. Los mismos roles, misma calidez, misma jerarquía — solo invertida.

**The One Accent Rule.** El coral (#ff6b6b) es el único acento cromático del sistema. No hay secondary ni tertiary accent. Los colores de estado semántico (sky-500 para "planificando", emerald-500 para "en curso") son excepciones funcionales, no parte de la paleta de identidad.

## 3. Typography

**Display Font:** Playfair Display (con fallback Georgia, serif)
**Body Font:** Inter (con fallback system-ui, sans-serif)

**Character:** Playfair lleva la emoción del destino — los nombres de viajes, los títulos de página, las cifras de estadísticas. Inter lleva la operación — listas, labels, metadatos, formularios. La combinación serif/sans es el eje visual que separa el "soñar" del "planificar".

### Hierarchy

- **Display** (Playfair, 700, 30px / 1.25lh): Nombres de viajes en tarjetas hero, página de título "Mis viajes", nombre de usuario en perfil. Solo Playfair.
- **Headline** (Playfair, 700, 24px / 1.3lh): Nombres de viajes en tarjetas grid, títulos de secciones principales.
- **Title** (Inter, 600, 16px / 1.5lh): Cabeceras de sección, labels de tab, nombres en listas.
- **Body** (Inter, 400, 14px / 1.6lh, ≤65ch): Texto de descripción, contenido de notas, copy de estados vacíos.
- **Label** (Inter, 600, 11px / 1.4lh, +0.04em letterspacing): Badges de estado, chips de stats, metadatos de fecha/ciudad, contadores. NUNCA como eyebrow decorativo sobre cada sección.

**The Display Font Discipline Rule.** Playfair Display es exclusivamente para nombres propios (títulos de viajes, nombres de usuario, títulos de página). Nunca aparece en botones, labels, inputs, datos tabulares, ni metadatos. Si la duda existe, usa Inter.

**The Scale Ceiling Rule.** El heading de mayor tamaño en la app es 30px (display-sm). Las pantallas de app no necesitan display-2xl (72px); eso es para landing pages. Dentro de la app, más de 32px es demasiado.

## 4. Elevation

El sistema usa elevación por sombras para distinguir capas de contenido: superficies de primer plano (tarjetas, modales, nav) sobre el fondo base. Tonal layering (gradaciones de `--surface`) maneja micro-separaciones sin sombra.

**The Flat-By-Default Rule.** Las superficies están planas en reposo. Las sombras aparecen solo como respuesta a estado (hover = shadow-card-hover) o posición en el stack (modal, BottomNav, FAB). Ningún elemento tiene sombra heavy solo por decoración.

### Shadow Vocabulary

- **Card** (`0 2px 8px rgba(26,23,20,0.06), 0 0 0 1px rgba(26,23,20,0.04)`): Tarjetas en reposo. Sombra ambient muy suave + borde 1px casi invisible.
- **Card Hover** (`0 8px 24px rgba(26,23,20,0.12), 0 0 0 1px rgba(26,23,20,0.04)`): Tarjetas al hacer hover. Elevación evidente sin dramatismo.
- **Floating** (`0 8px 32px rgba(255,107,107,0.35)`): Exclusivo para el FAB de crear viaje y botones primarios con acento coral. La sombra tinted es una firma visual del primario.
- **Hero** (`0 20px 60px rgba(26,23,20,0.15)`): Imágenes de viaje en hero. Gran difusión, poco opacidad.
- **Modal** (`0 24px 80px rgba(26,23,20,0.2)`): Overlays modales y drawers.

En dark mode: se eliminan sombras oscuras, se reemplazan por bordes 1px `rgba(255,255,255,0.07/0.13)` — separación tonal, no shadow.

## 5. Components

### Buttons

Táctiles y confiados — tienen peso visual, responden con energía, nunca se ven desactivados en reposo.

- **Shape:** Gently curved (12px / rounded-xl). No square, no pill por defecto.
- **Primary:** Brand coral (#ff6b6b) background, blanco text, shadow-floating (coral tinted). Padding: 10px vertical, 16px horizontal (md) / 12px-24px (lg).
- **Hover / Focus:** Deepens to #fa3333, floating shadow se intensifica. Focus ring: 2px solid #FF6B6B, offset 2px.
- **Secondary:** Superficie blanca, borde ink/10, shadow-card. Hover: superficie-subtle background, borde ink/20.
- **Ghost:** Fondo transparente, texto ink-muted. Hover: superficie-subtle background, texto ink.
- **Danger:** Red-500, hover red-600. Reservado exclusivamente para acciones destructivas (eliminar, cerrar sesión).
- **Disabled:** opacity-50 + cursor-not-allowed en todos los variants.

### Cards / Containers

La unidad visual más importante del sistema — las tarjetas de viaje definen el carácter visual de Tabi.

- **Trip Card (grid):** Aspect ratio 4:5. Full-bleed cover image. Gradient vignette bottom (black/80 a transparent). Esquinas 16px. Status badge top-left, countdown badge top-right. Título en Playfair/Display blanco, meta en Inter/label blanco/60.
- **Trip Hero Card:** Aspect ratio libre (min 280px height). Same full-bleed treatment pero más ancho. CTA frosted glass (bg-white/15, border-white/20) en el interior.
- **Surface Card (info, stats, menu):** Fondo surface-white, borde ink/6, esquinas 16px, shadow-card. Sin foto. Padding 16-20px.

**The Vignette Rule.** Toda tarjeta con foto full-bleed lleva un gradient vignette hacia abajo: `from-black/80 via-black/20 to-black/5` (o equivalente). Nunca texto directamente sobre foto sin este treatment.

### Inputs / Fields

- **Style:** Fondo surface-white, borde ink/10, esquinas 12px. Padding 12px vertical, 16px horizontal.
- **Focus:** Ring 2px solid brand-400/30 + borde brand-400. Sin outline nativo.
- **Error:** Borde red-300, texto de error red-500 debajo (12px, sin icon).
- **Placeholder:** Color ink-faint (#a09890) — ≥4.5:1 contrast verificado.
- **Label:** Inter 14px, weight 500, ink (no ink-muted — debe ser legible).

### Navigation

**Bottom Nav (mobile):** Fija, bottom-0, altura 64px. Fondo surface-white, borde-top ink/6. Dos ítems (Viajes, Perfil) a los lados; FAB de 56px en el centro, elevado -20px, circular, brand-coral, shadow-floating. Ítem activo: text-brand-400. Ítem inactivo: text-ink-faint.

**Sidebar (desktop ≥768px):** 240px fijo, izquierda. Mismo fondo surface-white, borde-right ink/[0.06]. Logo top, nav items medio, user info bottom.

**The FAB Elevation Rule.** El botón de crear viaje (FAB) siempre flota visualmente sobre el BottomNav con `relative -top-5`. Es la acción primaria del sistema y merece jerarquía visual. No lo aplanies ni lo metas dentro del nav flush.

### Chips / Badges

- **Status chips:** Pill full-round, 10px font bold. Planning: sky-500/90 bg. Active: emerald-500/90. Past: black/40 + text-white/70.
- **Countdown badge:** Brand-coral (#ff6b6b) sólido, blanco text, shadow-sm. Aparece solo cuando el viaje sale en ≤30 días.
- **Stat pills:** Surface-white bg, borde ink/6, esquinas 12px. Icon brand-400 (12px) + value semibold + label ink-faint text-xs.

### Profile Stats

Grid de 3 columnas. Cada celda: surface-white, borde ink/6, rounded-2xl, padding 16px. Icon brand-400 arriba, número en Playfair Display/bold grande, label Inter text-11 ink-faint abajo.

## 6. Do's and Don'ts

### Do:

- **Do** usar Playfair Display solo para nombres de viajes, título de página y nombre de usuario. Inter para todo lo demás.
- **Do** aplicar el coral (#ff6b6b) exclusivamente en botones primarios, FAB, BottomNav active, countdown badges y el focus ring. Su rareza es su poder.
- **Do** aplicar `shadow-floating` (coral-tinted) solo al FAB y al botón primario — nunca a elementos decorativos.
- **Do** respetar el vignette `from-black/80 via-black/20 to-black/5` en toda tarjeta con foto. Texto sobre foto directamente sin gradient está prohibido.
- **Do** usar aspect ratio 4:5 en TripCards del grid y mínimo 280px de alto en HeroTrip.
- **Do** respetar tamaños de toque ≥44×44px en todos los elementos interactivos móvil.
- **Do** testar contraste: body text ≥4.5:1, texto grande ≥3:1. El ink-faint (#a09890) sobre surface-white (blanco) cumple en labels pequeños — no uses nada más claro.
- **Do** animar con `ease: [0.4, 0, 0.2, 1]` (ease-out standard) a 150-250ms para transiciones de estado, 300-400ms para entradas de página.
- **Do** añadir `@media (prefers-reduced-motion: reduce)` con `transition: none` / `animation: none` para todas las animaciones.
- **Do** mantener el dark mode usando las CSS custom properties `--surface`, `--ink` etc., con la clase `.dark` en `<html>`. Nunca hardcodear colores dark en componentes individuales.

### Don't:

- **Don't** usar azul corporativo, grids de precio tipo marketplace ni sensación transaccional — Tabi no es Booking.com ni Airbnb.
- **Don't** crear directorios de reseñas con rating stars y listas densas — no es TripAdvisor.
- **Don't** poner fotos de viaje como único contenido sin estructura de planificación debajo — no es Instagram.
- **Don't** usar Playfair Display en botones, labels, inputs, datos tabulares, badges ni metadatos.
- **Don't** usar más de un acento cromático (el coral). Los colores de estado semántico (sky, emerald) son funcionales, no identidad.
- **Don't** aplicar `shadow-floating` (coral-tinted) a elementos que no son el FAB ni el botón primario. Es una firma, no una decoración.
- **Don't** usar `background-clip: text` con gradiente. Texto siempre en color sólido.
- **Don't** usar `border-left` > 1px como stripe de color en cards o listas.
- **Don't** poner un eyebrow uppercase tracked sobre cada sección (el patrón "SOBRE NOSOTROS / PROCESO / PRECIOS"). Si la sección no es una secuencia real numerada, no lleva numeración.
- **Don't** animar propiedades de layout CSS (width, height, top, left). Solo transform y opacity para animaciones de movimiento.
- **Don't** usar bounce ni elastic en easing. Ease-out estándar `[0.4, 0, 0.2, 1]` o quart/expo para salidas rápidas.
- **Don't** poner texto de cuerpo sobre una foto sin el gradient vignette. Siempre `from-black/80` como mínimo.
- **Don't** escalar headings más de 32px dentro de la app (no en landing). La landing puede usar display-2xl; la app no.
