# HANDOFF — Pulido visual/UX de Tabi (para el siguiente agente)

> Escrito el 2026-07-13 de madrugada por la sesión anterior (Claude Fable).
> El usuario (Juan) pidió: "sigue hasta tener algo similar a Wanderlog; si hay
> dudas crea todas las combinaciones para decidir mañana; deja instrucciones
> bien definidas para que otro modelo continúe". Este documento ES esas
> instrucciones. Léelo entero antes de tocar nada.

## 0. Reglas de oro de este proyecto (no negociables)

1. **npm local está ROTO** (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`, MITM del antivirus/proxy). NO se pueden instalar dependencias nuevas en esta máquina. Todo se hace sin librerías nuevas (ya se hizo así con analytics e i18n). `npx tsc --noEmit` y `npm run dev` SÍ funcionan. Ese mismo MITM hace que el dev server local a veces falle el fetch a Supabase (500 locales que NO existen en prod).
2. **Deploy**: push a `main` → Vercel auto-deploy. La señal fiable de deploy vivo es el check-run "Vercel Production" en GitHub: `gh api repos/JuanManiglia/Tabi/commits/<sha>/check-runs`. NO uses el fingerprint de chunks.
3. **Typecheck siempre** antes de commitear: `npx tsc --noEmit`.
4. **Verificación visual obligatoria antes de subir UI**: navegador headless de gstack (`~/.claude/skills/gstack/browse/dist/browse`) contra `npm run dev`. Para componentes tras login (Google OAuth, no automatizable): crear página temporal `app/debug-x/page.tsx` con datos mock + excepción temporal en `middleware.ts` (añadir `|debug-x` al regex isPublic), capturar, y BORRAR ambas cosas antes de commitear. Patrón ya usado 3 veces (wizard, Modo Hoy, recap).
5. **Patrón visual de secciones** (el usuario rechazó una sección por saltárselo): contenedor `max-w-xl space-y-3`; empty state = `flex flex-col items-center text-center py-12` + tile `w-14 h-14 rounded-2xl bg-surface-subtle` + título `font-display text-display-xs font-semibold` + subtítulo `text-ink-muted text-sm mt-2 text-balance`; botón añadir dashed después. Referencia canónica: `components/trips/StaysSection.tsx:48-78`.
6. **Commits de diseño atómicos**: `style(design): FINDING-NNN — descripción`. Uno por fix.
7. **Coste de APIs = obsesión del usuario.** Nada de llamadas nuevas a Google sin cuota + caché compartida (ver route_cache/place_hours como patrón). Open-Meteo y frankfurter son gratis.
8. DESIGN.md (raíz) es la spec; la dirección es "Wanderlog premium funcional", NO revista editorial (memoria del proyecto).

## 1. Estado al entregar

- Roadmap completo P0/P1/P2 (ver `docs/legacy/ROADMAP.md`). Migración 029 aplicada según el usuario (confirmar si dudas: las features degradan con aviso si falta).
- **Pendiente del usuario**: cambiar la clave PostHog `phx_` (personal, incorrecta y secreta) por la Project API Key `phc_` en Vercel + borrar la personal. Hasta entonces analytics no recibe eventos.
- Auditoría de diseño hecha (2026-07-13). Fixes YA aplicados y pusheados (F-001..F-005, commits `d98469a..1eb08b1`): resiliencia /templates, escala H2/H3 landing unificada, 8 chips dark-mode, token `shadow-card-rest`, radio 2xl en TripCard/HeroTrip/EmptyState, icono Backpack en Equipaje.

## 2. Decisiones pendientes del usuario (esperar su elección)

Board visual: `C:\Users\jamr1\.gstack\projects\JuanManiglia-Tabi\designs\design-audit-20260713\decision-board.html` (abrir en navegador).

1. **Hero landing**: A con blobs (actual) / B sin blobs. Si elige B: borrar los 2 divs "Decorative blobs" en `app/page.tsx:74-76`.
2. **Features multicolor vs solo coral**: si elige coral, aplicar en `components/landing/FeaturesSection.tsx` el mapeo violeta/esmeralda/cielo/ámbar/rosa → tintes brand (la regex exacta usada para la variante está en el historial; regenerable a mano: iconBg `bg-brand-400/15`, iconColor `text-brand-400`, gradient `from-brand-400/[0.08]`, border `border-brand-400/[0.14]`).
3. **Login móvil**: propuesta B = banda de foto (~35vh) con overlay arriba del bloque de login SOLO en móvil (`md:hidden`), reutilizando la imagen/copy del split de escritorio en `app/(auth)/login/page.tsx`.
4. **Eyebrows MAYÚSCULAS** en secciones internas: recomendación = bendecirlos (opción A): añadir a DESIGN.md como token `section-label` y opcionalmente crear utilidad CSS. Si el usuario elige B, es un cambio amplio (15+ sitios listados abajo).

## 3. Refactors grandes especificados (hacer en este orden, 1 commit cada uno)

Origen: auditoría de consistencia (subagente, 2026-07-13). Cifras del censo verificadas.

### R1 — Tokens tipográficos (CRÍTICO; ~361 tamaños arbitrarios, 17 escalones, 78 con medio píxel)
1. En `tailwind.config.ts` → `fontSize`: añadir `caption: ['10px', {lineHeight: '1.4'}]`, `label: ['11px', {lineHeight: '1.4'}]`, `'body-sm': ['12px', {lineHeight: '1.5'}]`, `'body-md': ['13px', {lineHeight: '1.5'}]`.
2. Codemod por lotes (PowerShell -replace, el Edit tool para casos con contexto): `text-[9px]`,`text-[9.5px]`,`text-[10px]`,`text-[10.5px]` → `text-caption`; `text-[11px]`,`text-[11.5px]` → `text-label`; `text-[12px]`,`text-[12.5px]` → `text-body-sm`; `text-[13px]`,`text-[13.5px]` → `text-body-md`. OJO: revisar visualmente después (headless, páginas debug) porque los half-px desaparecen.
3. Commit por carpeta (landing / trips / itinerary / map) para poder revertir fino.

### R2 — Adoptar `components/ui/Button.tsx` (hoy con CERO imports; ~45 botones primarios a mano en ~10 recetas)
El componente ya cumple la spec (rounded-xl + shadow-floating). Añadirle prop `size: 'sm'|'md'|'lg'` y migrar los primarios inline (lista de sitios en la auditoría: LedgerSection:153, BudgetTab:164, BookingsSection:267, TodaySection:263, StaysSection:280, FlightsSection:489, ExpenseSheet:256, RecapView:253…). Migrar 5-6 por commit, verificando en debug pages.

### R3 — IconButton táctil (botones de borrar hover-reveal de 22-30px, app mobile-first)
Crear `components/ui/IconButton.tsx` con área mínima 44×44 (padding + flex center) y visible-a-baja-opacidad en `(hover: none)` (media query `pointer-coarse`). Sustituir en: FlightsSection:178, StaysSection:126, WishlistSection:190, LedgerSection:302/323, PackingSection:183, AttachmentList:120, DiarySection:367, PlaceItem:217/224, CollaboratorsSection:273/308.

### R4 — `lib/design/colors.ts` puente para JS-land
Exportar los hex de marca/categoría desde un único módulo para consumidores no-Tailwind (MapPanel markers, DayPicker modifiersStyles en CreateTripModal:427 — ahí hay `#FFE8E8`/`#E71111` fuera de paleta: cambiar a `#FFF1F1`/`#C30A0A` de DESIGN.md). Limpiar hex sueltos: TodaySection:295 `#A8A29E`→token, NativeIntro:41-71, BadgesShelf:55.

### R5 — Constantes de layout
`tailwind.config.ts` → `spacing: { gutter: '52px', sidebar: '240px' }` y sustituir `pl-[52px]`/`min-h-[52px]` (DayColumn:295/360/510, SegmentConnector:58) y los 240px (Sidebar:48, AppShell:39, TripDetailView:161, TripDetailHeader:154).

## 4. Backlog no-diseño que quedó aparcado (contexto en docs/legacy/ROADMAP.md)

Web push (necesita VAPID + emisor + npm roto), Sentry, Stripe (esperar 10+ early adopters), split de MapPanel (1.474 líneas), gate Pro de adjuntos, v1.1 del ledger (pagador en gastos de lugar), XP por visitas en Modo Hoy, i18n del interior de la app (infra lista: `lib/i18n.ts`, diccionarios por componente).

## 5. Cómo verificar tu trabajo (checklist por cambio de UI)

```
npx tsc --noEmit                         # limpio
npm run dev                              # puerto en el output
~/.claude/skills/gstack/browse/dist/browse goto http://localhost:3000/...
# capturar viewport 1280x900 y 375x812, comparar con Hospedaje/StaysSection
git add <archivos> && git commit -F <msg>  # atómico; msg sin acentos raros si el hook molesta
git push origin main
gh api repos/JuanManiglia/Tabi/commits/<sha>/check-runs   # esperar "Vercel Production: success"
```

El usuario habla español; responde siempre en español. Es directo, agradece el criterio propio y odia el gasto de API sin control.
