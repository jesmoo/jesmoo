---
title: "Sobre Jesús Moo"
description: "Ingeniero full-stack con enfoque en backend, en Guadalajara, México. Encuentro el problema en producción, lo diagnostico, lo arreglo y lo blindo."
lang: es
translationKey: about
updated: 2026-12-13
---
Soy Jesús Moo (mi nombre también aparece escrito como Jesus Moo). Soy ingeniero full-stack con enfoque en backend, vivo en Guadalajara, México, y trabajo en software desde enero de 2021.

## De dónde vengo

Empecé como desarrollador frontend. Me importaba cómo se sentía una interfaz, y eso me llevó a las preguntas de fondo: por qué una lista tarda quince segundos en cargar, por qué un filtro dice "0 resultados" cuando en realidad se agotó el tiempo, por qué un job falla sin que nadie se entere. Con los años mi trabajo fue bajando por el stack. Hoy escribo sobre todo TypeScript y Node.js, con React cuando el producto lo necesita, y paso la mayor parte del tiempo en datos, rendimiento y confiabilidad.

## Cómo trabajo

Sigo cuatro pasos, en este orden.

1. **Encontrar el problema en producción.** Parto de un síntoma que alguien puede observar, no de un ítem del backlog.
2. **Diagnosticar la causa raíz.** Quiero la razón real, con evidencia, antes de tocar código.
3. **Arreglarlo.** El cambio más pequeño que elimine la causa.
4. **Blindarlo.** Un índice, un guard, un validador o una alerta, para que el mismo problema no regrese sin que nadie lo note.

Por ejemplo, bajé las queries de listas en las cuentas más grandes de unos 15 s a 235 ms (una cifra que medí yo), y el arreglo incluyó un guard para que un filtro que escanearía demasiado falle de forma visible. También me gusta borrar sistemas viejos cuando sale su reemplazo: un pull request mío eliminó decenas de miles de líneas.

Los cambios riesgosos los hago por etapas: flags con valor por defecto explícito, migraciones en dry-run por defecto y una nota de riesgo en cada resumen.

## Cómo trabajo con IA

Uso agentes de código todos los días, sobre todo Claude Code y el CLI de Codex. Mi regla es simple: yo especifico, acoto, reviso y verifico. Un agente de código escribió parte del código, y yo respondo por las decisiones de producción. No digo que escribí a mano lo que escribió un agente, y no presumo ningún multiplicador de productividad. Lo que sí puedo reclamar es lo que es mío: elegir qué construir, escribir las restricciones, encontrar los problemas y comprobar el resultado.

## Dónde y cuándo

Estoy en Guadalajara, en UTC-6 todo el año, así que mi día se traslapa con el horario de oficina de Estados Unidos. Trabajo en remoto.

Mi idioma nativo es el español y trabajo en inglés a nivel profesional (B2–C1). Soy licenciado en Ciencias Computacionales por la Universidad Tecmilenio (2025); la terminé mientras trabajaba de tiempo completo.

## Contacto

La única dirección que uso para este sitio es hello@jesmoo.com. Mis puestos están en la [página de experiencia](/es/experience/).
