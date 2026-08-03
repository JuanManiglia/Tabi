---
title: Problema y Usuarios
type: vision
status: vivo
created: 2026-08-03
tags: [tabi, problema, usuarios, jtbd]
---

# Problema y Usuarios

## El problema, por capas

1. **Superficie** — planificar un viaje multi-día es malabarismo entre Google Maps,
   hojas de cálculo, notas y grupos de WhatsApp. Nada conecta el *dónde* con el *cuándo*
   ni con el *cuánto cuesta*.
2. **Media** — las herramientas que sí lo conectan (Wanderlog) son **lentas**, están en
   inglés y sus tiempos son decorativos: no te dicen si el plan cabe, ni si llegarás
   con el templo cerrado.
3. **Fondo** — el día del viaje, el plan se queda en el papel: nadie recalcula por ti
   cuando vas tarde, y los gastos del grupo acaban en una discusión de sobremesa.

## Personas

### 1. El organizador (persona primaria — el fundador es este usuario)
Viajero hispanohablante que planifica viajes largos (p. ej. Japón, 17 días, 6 destinos,
100+ paradas). Obsesionado con que el plan sea **realista**: horarios de cierre,
Shinkansen vs tren, cuánto se tarda de verdad.
- **JTBD**: *"Cuando planifico un día con 10 paradas, quiero saber si me cabe y qué
  sacrificar si no, para no descubrirlo en la calle."*

### 2. El colaborador editor
Pareja/amigo del organizador. Añade sitios, vota, escribe en el diario, reparte gastos.
- **JTBD**: *"Cuando el grupo planifica, quiero aportar sitios y ver cuánto me toca
  pagar, sin pelearme con la herramienta."*

### 3. El invitado lector
Familiar o amigo que viene al viaje pero no planifica.
- **JTBD**: *"Quiero ver el plan y sugerir deseos, sin miedo a romper nada."*
- La interfaz le muestra **solo** lo que puede hacer (Ronda I, [[Decision-Log]]).

### 4. La agencia (futuro, tier Agencia)
Crea rutas base ("Rutas Japón") que el viajero clona y personaliza. Ver [[PRD]] §B2B.

## Por qué las alternativas se quedan cortas

| Alternativa | Dónde falla |
|---|---|
| Google Maps + listas | Sin días, sin tiempos encadenados, sin gastos, sin colaboración real |
| Hoja de cálculo | Sin mapa, sin rutas, mantenimiento manual infinito |
| Wanderlog | Lento; tiempos no accionables; inglés; sin aviso de cierres ni "qué saltar" |
| Notion/Docs | Documento, no herramienta: nada calcula nada |

> [!tip] El diferencial defendible
> No es "tener mapa + lista" (eso ya existe). Es el [[Motor-de-Tiempos]]: estancias
> imputadas y editables, cadena de llegadas, avisos de cierre, sugerencias de salto
> protegiendo ⭐, y el modo en vivo con GPS. Eso convierte un tablero bonito en un
> copiloto.
