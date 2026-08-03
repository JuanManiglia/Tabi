---
title: Visión del Producto
type: vision
status: vivo
created: 2026-08-03
tags: [tabi, vision]
---

# Visión del Producto

**Tabi** (旅, "viaje") es el planificador de viajes que un grupo de amigos
hispanohablantes usa desde el sofá hasta la calle: planificas el itinerario día a día
sobre el mapa, la app te dice **si el plan cabe de verdad** (tiempos, cierres,
trayectos), repartes los gastos, y el día del viaje se convierte en tu **compañero de
ruta en vivo**.

## La tesis

> [!note] El hueco
> Wanderlog demostró que la gente quiere planificar sobre mapa con itinerario visual…
> y a la vez es **lento y pesado**. Tabi copia lo que Wanderlog hace bien y compite en
> lo que hace mal: **velocidad, honestidad de tiempos y español nativo**.

Frase-guía del fundador: *"me gusta cómo se ve Wanderlog, lo que no soporto es que es
muy lento"*.

## Pilares

1. **Mapa + itinerario como una sola cosa.** El día se ve como recorrido (línea de ruta,
   pines numerados) y como lista — sincronizados en ambas direcciones.
2. **Tiempos honestos.** Cada parada tiene llegada estimada y estancia visible/editable;
   el día avisa cuando no cabe o cuando llegas después del cierre — y sugiere qué saltar
   protegiendo lo imprescindible (⭐). Deep-dive: [[Motor-de-Tiempos]].
3. **Compañero de ruta.** El día del viaje, el cronograma se ancla a la hora real y al
   GPS: "si sigo ahora, llego a las X". Marcar visitado recalcula todo.
4. **El dinero, claro.** Todo gasto (lugar, hotel, transporte, reserva) entra al
   presupuesto con reparto entre las personas del viaje; el presupuesto mide **tu** parte.
5. **Colaborativo con roles de verdad.** Editores planifican; lectores miran, desean y
   opinan — y la interfaz de cada rol solo muestra lo que puede hacer.
6. **Rápido y de marca.** Interacciones táctiles, cargas con la maleta animada (旅),
   superficies sólidas, coral disciplinado. Ver [[Diseno-UX-UI]].

## No-objetivos (por ahora)

- **No** somos un buscador/reservador (no vendemos vuelos ni hoteles; guardamos tus reservas).
- **No** hay turn-by-turn con voz propio — "Abrir en Google Maps" cubre ese último tramo
  hasta que la tracción justifique app nativa completa ([[Decision-Log]] §Nativa).
- **No** hay red social abierta; lo social es dentro del grupo del viaje (votos,
  comentarios, diario) y plantillas anonimizadas opt-in.
- **No** English-first: español primero, i18n en superficies públicas.

## Cómo se ve el éxito

| Horizonte | Señal |
|---|---|
| Ahora | El viaje real a Japón (nov 2026) se planifica y ejecuta entero en Tabi sin abrir hojas de cálculo |
| v1.x | 10-20 early adopters orgánicos pidiendo Pro → activar Stripe ([[PRD]]) |
| v2 | Plantillas opt-in alimentan `/explore` y traen tráfico; agencias usan tier Agencia |

Personalidad de marca: **Aventurero · Cálido · Moderno**. Anti-referencias: Booking,
TripAdvisor, Instagram. North Star visual: *"La Sala de Mapas"*.
