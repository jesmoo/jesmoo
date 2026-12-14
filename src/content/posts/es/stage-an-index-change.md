---
title: "Cambia un índice por etapas: que el primer PR no haga nada"
description: "Cómo desplegué un índice de atributos por etapas, empezando con un pull request que no cambia nada, y por qué los índices grandes piden revisar capacidad."
lang: es
translationKey: stage-an-index-change
pubDate: 2026-12-13
tags: [databases, indexing, deployment, mongodb]
caseStudy: es/largest-tenants-timeouts
---

Despliega un cambio de índice por etapas y haz que la primera sea un pull request que no cambie ningún comportamiento. El mío solo agregó campos inertes y un índice de reparación, así que pude revisarlo, desplegarlo y revertirlo con muy poco riesgo, y cada etapa posterior tuvo una base probada.

## El problema que resolvía

Un search index que usábamos para atributos personalizados crecía con cada atributo nuevo que creaba un cliente. Es un problema de capacidad con cronómetro: entre más personalizan los clientes, más grande el índice, más lentas las construcciones y más pesada la memoria. Quería un diseño cuyo tamaño no dependa de cuántos atributos existan.

El detalle es que cambiar el diseño de un índice en colecciones grandes toca tres cosas a la vez: la forma de los datos, la definición del índice y la ruta de lectura. Si haces las tres en un solo deploy, un bug en cualquiera parece un bug en todas.

## El plan por etapas

Lo partí en varios pull requests, cada uno seguro de desplegar solo. Solo la etapa 1 es exactamente lo que desplegué primero; las etapas posteriores son el plan en líneas generales.

**Etapa 1: agregar, no usar.** Agrega los campos nuevos a la ruta de escritura y agrega un índice de reparación. Nada los lee todavía. Si algo se rompe, el comportamiento anterior queda intacto porque nada depende de los campos nuevos.

**Etapa 2 y siguientes: llenar y verificar.** Llena los campos nuevos de los registros existentes y compáralos con la fuente de verdad anterior antes de que algo los lea.

**Última: cambiar las lecturas y retirar el diseño anterior.** Las lecturas pasan al índice nuevo solo después de verificar los datos, con una vía de regreso, y el índice viejo se elimina solo después de que el nuevo haya cargado tráfico real.

El orden importa más que el número exacto de etapas. Cada etapa responde una pregunta, y la siguiente empieza solo cuando esa respuesta es sí.

Una versión simplificada de la primera etapa se ve así:

```ts
// Simplificado. Etapa 1: escribe el campo nuevo, no lee nada de él.
async function saveAttribute(record: Record, attr: Attr): Promise<void> {
  await db.records.updateOne(
    { _id: record.id },
    {
      $set: {
        [`attributes.${attr.key}`]: attr.value, // comportamiento existente
        attributeSearch: toFixedShape(record), // nuevo, inerte: aún sin lectores
      },
    },
  );
}
```

Y la regla correspondiente para la revisión: cualquier lectura de `attributeSearch` en este PR es motivo para rechazarlo.

## Por qué "el primer PR no hace nada" es el punto

Un cambio que no hace nada es lo más barato de revisar. Quien revisa puede comprobar la afirmación "ningún lector depende de esto" buscando en el código, que es un hecho verificable, no un juicio sobre rendimiento. También es lo más barato de revertir, porque no hay nada a lo cual regresar.

Además te da algo real que mirar antes de la parte riesgosa. Los campos nuevos ya existen en producción, escritos por tráfico real. Puedes inspeccionarlos, medir su tamaño y encontrar los casos límite (valores vacíos, caracteres raros, strings larguísimos) mientras nadie depende de ellos. Un bug encontrado en este punto es un ticket. Un bug encontrado después del cambio es un incidente.

## Construir un índice es carga: revisa la capacidad primero

Construir un índice en una colección grande no es gratis. Lee la colección y escribe el índice, y compite con el tráfico vivo por I/O, memoria y, en un search index, por espacios de construcción. En colecciones chicas ni lo piensas. En las colecciones de las cuentas más grandes es un evento de producción.

Antes de cada etapa que construye algo, hazte tres preguntas:

1. ¿El clúster aguanta la construcción a esta hora, con el tráfico actual?
2. Si la construcción es lenta o falla, ¿qué ve el cliente? (En la etapa 1 la respuesta era "nada", y ese es el punto.)
3. ¿Puedo detenerla, y qué estado deja?

Si las respuestas no estaban claras, la etapa esperaba. Un índice de reparación va en la etapa temprana por la misma razón: es lo que te permite corregir datos que resulten mal sin una operación más pesada después.

## De qué no protege esto

Dividir por etapas te protege de acoplar varios riesgos en un solo deploy. No te protege de un diseño equivocado. Si la forma de tamaño fijo no puede responder las queries que corren los clientes, te enteras tarde, después de varias etapas de trabajo. Revisar las formas de query contra el diseño antes de la etapa 1 reduce ese riesgo, pero no lo elimina. El costo honesto de trabajar por etapas es que toma más tiempo de calendario, porque cada etapa hay que desplegarla, observarla y aceptarla.

## Qué haría diferente

Escribiría la condición de salida de cada etapa antes de empezar, no al llegar a ella. "La etapa 2 termina cuando el campo nuevo coincide con la fuente anterior en todos los registros que revisamos" es una oración que debería existir en el plan, con un script que la evalúe. Las verificaciones que solo viven en tu cabeza son fáciles de saltar. Un plan con compuertas escritas lo puede retomar un compañero, y no te permite saltártelas un día de cansancio.

También decidiría antes el rollback de la última etapa. Cambiar las lecturas es la única etapa con efecto visible para el cliente, y "podemos revertir el deploy" solo es un rollback si el índice viejo todavía existe. Conservarlo hasta que el nuevo haya cargado tráfico real es un seguro barato. La historia completa, incluido el trabajo de filtros contains al que esto alimentó, está en el caso de estudio: [Cómo arreglé los timeouts en las cuentas más grandes de un SaaS B2B](/es/work/largest-tenants-timeouts/).
