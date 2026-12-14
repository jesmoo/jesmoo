---
title: "Un motor en lugar de dos: retirar el motor legacy"
seoTitle: "Un motor en lugar de dos: retirar el legacy"
description: "Tras lanzar un motor nuevo, detuve el legacy y lo eliminé: quedó una sola ruta de lectura que mantener y probar."
lang: es
translationKey: one-engine-not-two
kind: work
context: "SaaS B2B de EE. UU."
role: "Ingeniero de software"
period: "2025"
stack: [TypeScript, Node.js, MongoDB]
outcome: "Una ruta de lectura en lugar de dos; un solo pull request revisado eliminó el motor legacy."
readouts:
  - { value: "1 ruta de lectura", label: "por mantener y probar tras retirar el motor legacy", selfReported: false }
  - { value: "1 PR", label: "eliminó el motor legacy en un solo pull request revisado", selfReported: false }
flow:
  caption: "La limpieza que sigue a un lanzamiento, en el orden en que la traté."
  steps:
    - { label: "Detener el motor legacy", note: "Ya no corre, así que nada alimenta la ruta vieja." }
    - { label: "Servir el motor nuevo en cada lectura", note: "Ninguna lectura elige ya entre dos motores." }
    - { label: "Borrar sus datos de control", note: "Los datos de control del motor legacy se van con él." }
    - { label: "Retirar el flag de rollout", note: "Un flag con una sola rama viva es peso muerto." }
    - { label: "Monitorear la ruta de fallback", note: "El fallback a la ruta vieja se ve, no pasa en silencio." }
order: 3
featured: true
---

## Contexto

Trabajo en un producto SaaS B2B. Se lanzó un motor nuevo y el motor legacy seguía corriendo a su lado. El lanzamiento estaba terminado en el sentido de que los clientes ya recibían el motor nuevo. No estaba terminado en el sentido que importa al código: había dos motores vivos.

## El problema

Dos motores significaban dos rutas de código que mantener y dos conjuntos de comportamiento que probar. Cada cambio en esa zona tenía que responder una pregunta que nadie quería hacer: ¿esto también aplica a la ruta legacy? El motor legacy además tenía sus propios datos de control, que algo tenía que seguir escribiendo y algo tenía que seguir leyendo. Un flag de rollout todavía decidía qué motor usaba una lectura.

Nada de eso es una caída. Es un impuesto lento que se cobra en cada cambio futuro.

## Restricciones

- Necesitaba una ventana de operación solo con el motor nuevo antes de dar la migración por terminada. Borrar código el día del lanzamiento no es un plan.
- Borrar es difícil de deshacer cuando los datos ya no existen. El orden de los pasos importaba más que la velocidad.
- El cambio era grande. Algo que quita tanto código tiene que seguir siendo revisable.
- Si el motor nuevo caía alguna vez a la ruta vieja, quería enterarme por el monitoreo y no por un cliente.

## Qué hice

Traté la limpieza como parte del lanzamiento y la ordené para que cada paso fuera seguro por sí solo.

1. **Detuve el motor legacy.** Dejó de correr antes de borrar nada. Si algo todavía dependía de él, quería que saliera a la luz mientras el código y los datos seguían ahí.
2. **Serví el motor nuevo en cada lectura.** Después de este paso ninguna lectura elegía entre motores. Este es el paso que realmente crea "un solo motor"; el resto es limpieza.
3. **Borré sus datos de control.** Sin motor que escribiera en ellos y sin lecturas que dependieran de ellos, no tenían razón de existir.
4. **Retiré el flag de rollout.** Un flag cuya rama vieja ya no existe es una trampa: tarde o temprano alguien lo cambia y espera que pase algo.
5. **Agregué monitoreo en la ruta de fallback.** Un fallback breve es normal. Uno persistente significa que la ruta nueva no está respondiendo, y el monitoreo lo hace visible.

La alternativa era dejar el motor legacy "por si acaso". No lo hice porque el costo se paga todos los días y la seguridad que compra es en buena parte imaginaria: cuando los datos de los que depende envejecen, volver a él ya no es volver a un sistema que funciona. El monitoreo de la ruta de fallback me dio una mejor señal que un motor dormido.

El pull request que borró era grande a propósito. Partirlo en muchos pequeños habría dejado el código en estados a medio quitar, con código muerto que parecía vivo. Un cambio que quita un concepto es más fácil de revisar que muchos que quitan cada uno un fragmento. Revisarlo significó comprobar qué quedaba y quién llamaba a qué, no leer cada línea eliminada.

## Resultado

- Una sola ruta de lectura que mantener y probar.
- Un solo pull request revisado eliminó el motor legacy.
- Sus datos de control y el flag de rollout ya no existen.
- Un fallback a la ruta vieja ahora se ve en el monitoreo.

## Qué haría distinto

Planearía el borrado antes del lanzamiento, no después. La lista era obvia a posteriori: el motor, sus datos, su flag. Si hubiera sido un ticket con responsable y fecha objetivo desde el día del lanzamiento, los dos motores habrían convivido menos tiempo.

También escribiría de antemano los criterios de salida de la ventana de solo motor nuevo. Una definición escrita de "limpio" habría hecho la decisión más rápida y más fácil de defender.

## Mi parte

Fueron mías la decisión de borrar y el orden de los pasos, el monitoreo que hizo seguro el borrado, y la revisión y verificación del resultado.

El artículo relacionado es [Borrar el motor viejo es parte del lanzamiento](/es/blog/deleting-the-old-engine-is-part-of-the-launch/).
