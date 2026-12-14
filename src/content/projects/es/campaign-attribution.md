---
title: "Atribución de campañas que sobrevive al acortador de links SMS"
description: "Los clientes ven qué campaña generó cada conversión, en la lista y en exports, incluyendo contactos que regresan y campañas anteriores."
lang: es
translationKey: campaign-attribution
kind: work
context: "SaaS B2B de EE. UU."
role: "Ingeniero full-stack: especifiqué, construí con un agente de código, verifiqué"
period: "2025 a 2026"
stack: [TypeScript, Node.js, React, MongoDB]
outcome: "Conversiones por campaña en la lista y en exports, bien acreditadas para contactos que regresan y para campañas previas al tracking."
readouts: []
flow:
  caption: "Cómo viaja el id de campaña desde el envío hasta el conteo de conversiones por campaña."
  steps:
    - { label: "Envío", note: "El id de campaña sale como parámetro de tracking en el link." }
    - { label: "Acortado", note: "El link de SMS se acorta; el id tiene que sobrevivir." }
    - { label: "Crédito", note: "Los contactos que regresan se acreditan a la campaña por la que llegaron." }
    - { label: "Reporte", note: "Los conteos aparecen en la lista de campañas y en el export." }
order: 4
---

## Contexto

El producto envía campañas de email y SMS en nombre de los clientes, muchas veces para reactivar a personas que ya existen en el CRM del cliente. Los clientes quieren una sola respuesta en la pantalla de campañas: ¿qué campaña produjo el resultado?

## El problema

Los clientes no podían ver esa respuesta. La lista de campañas no mostraba conversiones por campaña, y tres huecos hacían que cualquier número fuera poco confiable:

- Los links de SMS se acortan, y el identificador de campaña tenía que sobrevivir a ese paso.
- Los contactos que regresan, personas que ya estaban en el sistema, quedaban fuera del funnel por una regla de exclusión por defecto, así que una campaña que los reactivaba no recibía crédito.
- Las campañas enviadas antes de que existiera el tracking no tenían atribución.

Además, un link sin parámetros de tracking no producía atribución y nadie avisaba a quien lo enviaba.

## Restricciones

- Los totales tenían que seguir siendo consistentes. Las pantallas existentes cuentan solo registros visibles, y los clientes ya comparan esos totales entre pantallas. Cambiarlos para facilitar la atribución habría roto números en los que ya confían.
- Las campañas viejas no se podían reenviar ni volver a rastrear. Lo que se hiciera por ellas tenía que partir de datos que ya existían.
- Los links se acortan, así que el diseño no podía asumir que un query string llega intacto.
- Un backfill corre sobre datos de producción, así que tenía que ser seguro de correr dos veces.

## Qué hice

**Conservar el id a través del acortador.** El identificador de campaña ahora se conserva en los links de SMS acortados. Tratar el link como una URL normal y esperar que el parámetro sobreviva funcionaría hasta que el primer link acortado lo pierda, y la falla sería silenciosa: las conversiones simplemente no se cuentan.

**Acreditar a los contactos que regresan sin mover los totales.** La regla de exclusión por defecto oculta algunos registros del funnel. Dejé la regla como está. El snapshot nocturno ahora acredita a esos contactos ocultos a la campaña por la que llegaron, y el desglose por campaña lee ese crédito. Los totales del funnel siguen contando solo lo visible, y los desgloses por campaña acreditan a la campaña correcta. El costo es una diferencia que hay que explicar: una campaña puede mostrar una conversión que el funnel no cuenta. Lo acepté porque la alternativa cambiaba totales que los clientes ya usan.

**Poner los conteos donde los clientes miran.** Los conteos de conversiones por campaña ahora se ven en la lista de campañas y en el export.

**Backfill de campañas viejas.** Los contactos anteriores se acreditan a campañas enviadas antes de que existiera el tracking. Como todo backfill de producción que escribo, corre en dry-run por defecto, es aditivo y se puede repetir sin riesgo, así que una corrida equivocada se revisa antes de que cambie algo.

**Avisar de links sin tracking.** Cuando a un link le faltan sus parámetros de tracking, el producto ahora lo advierte, para que el hueco salga a la luz cuando todavía se puede corregir.

## Resultado

Los clientes pueden responder "¿qué campaña produjo esto?" desde la lista y desde el export. Los contactos que regresan se acreditan a la campaña por la que llegaron, las campañas anteriores tienen atribución y un link sin tracking se señala. Casi todos los tickets del esfuerzo se cerraron (conteo del tracker de trabajo). No tengo una cifra de antes y después del comportamiento de los clientes, así que no publico ninguna.

## Qué haría diferente

Escribiría primero la prueba del acortador. El identificador es la única pieza que depende de un sistema que no controlo, así que merece una verificación automática que mande un link por el servicio real y compruebe el id del otro lado. Protegería el arreglo contra un cambio en ese servicio.

También explicaría dentro del producto, junto a los números, la diferencia entre los totales del funnel y los desgloses por campaña, en lugar de dejar que se descubra sola.

## Mi parte

Elegí el enfoque y escribí las restricciones: totales consistentes y un backfill repetible. Verifiqué el resultado en un ambiente de verificación. Un agente de código escribió parte del código. Yo lo revisé y soy responsable de las decisiones de producción, incluida la de no tocar los totales del funnel.
