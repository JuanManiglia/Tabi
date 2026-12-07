---
title: Tabi — Mapa de Contenido (MOC)
type: moc
status: vivo
created: 2026-08-03
tags: [tabi, moc, indice]
---

# 🧳 Tabi — Documentación

> [!note] Cómo usar este vault
> Abre la carpeta `docs/vault` como vault de Obsidian. Este README es el índice:
> cada `[[enlace]]` lleva a un documento. Los diagramas Mermaid y los callouts
> renderizan nativamente.

**Tabi** es un planificador de viajes colaborativo en español: itinerario día a día
sobre mapa, tiempos realistas, gastos con reparto y compañero de ruta en vivo.
La tesis: **tan bonito como Wanderlog, pero rápido**.

- **Producción**: https://tabi-app-six.vercel.app (web/PWA + APK Android vía Capacitor)
- **Estado**: features core completas y desplegadas; monetización diseñada, no activada.

## 01 — Visión
- [[Vision-del-Producto]] — qué es, pilares, no-objetivos, cómo se ve el éxito
- [[Problema-y-Usuarios]] — el problema por capas, personas, jobs-to-be-done
- [[Decision-Log]] — **el documento más valioso**: cada decisión con su porqué
- [[Glosario]] — vocabulario del dominio y del proyecto

## 02 — PRD
- [[PRD]] — requisitos funcionales (inventario real de features), métricas, alcance por fases

## 03 — TRD
- [[TRD]] — stack, decisiones técnicas, modelo de costes de APIs, preguntas abiertas
- [[Arquitectura]] — diagramas de sistema y secuencia, responsabilidades por componente
- [[Esquema-Backend]] — modelo de datos (ER), migraciones 001–040, modelo RLS de roles
- [[TRD-v2]] — base técnica de la 2.0: repo, datos local primero, cambios de servidor
- [[Motor-de-Tiempos]] — deep-dive del subsistema diferencial: estancias, llegadas, GPS en vivo, sugeridor

## 04 — Diseño
- [[Diseno-UX-UI]] — sistema visual, tokens, patrones y prohibiciones
- [[App-Flow]] — flujos de usuario (Mermaid), estados y errores

## 05 — Ejecución
- [[Plan-de-Implementacion]] — crónica de fases hechas + cola de lo aparcado
- [[Riesgos]] — registro de riesgos con mitigaciones
- [[Plan-v2]] — **Tabi 2.0**: decisiones V1–V18 tras el viaje a Japón, fases y cabos sueltos

---

## TL;DR de decisiones clave

| Área | Decisión | Detalle en |
|---|---|---|
| Posicionamiento | Wanderlog-bonito pero **rápido**; español primero | [[Vision-del-Producto]] |
| Stack | Next.js 14 + Supabase + Google Maps + Claude Haiku + Capacitor | [[TRD]] |
| Nativa | Capacitor (cascarón sobre la web en Vercel); RN solo con tracción | [[Decision-Log]] |
| Tipografía | **Se mantiene Playfair (serif)** — decisión del fundador | [[Diseno-UX-UI]] |
| Tiempos | Estancia por lugar (manual > IA cacheada > categoría) + cronograma encadenado | [[Motor-de-Tiempos]] |
| Gastos | Todo entra al presupuesto (lugares+hotel+transporte+reservas) con tres modos: Personal / Del grupo (÷N dinámico) / Por persona (precio por cabeza); el presupuesto mide **mi** gasto | [[Decision-Log]] |
| Roles | owner / admin / editor / viewer; lector = ver + wishlist + opinar | [[Esquema-Backend]] |
| Monetización | Freemium 3 tiers ($0 / $4.99 / $29) diseñado; Stripe cuando haya ~10 early adopters | [[PRD]] |
| Estado compartido | Fuente única en `TripDetailView`; callbacks estables (lección del bucle infinito) | [[Arquitectura]] |

> [!tip] Siguiente acción concreta
> Rodaje real del **viaje a Japón (nov 2026)** como test de campo: Modo Hoy + GPS en vivo
> + avisos de cierre en terreno. Lo que chirríe ahí define la próxima ronda. Ver [[Plan-de-Implementacion]].
