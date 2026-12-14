---
title: "Cómo arreglé los timeouts en las cuentas más grandes de un SaaS B2B"
description: "Los filtros contains en las cuentas más grandes bajaron de unos 15 s a 235 ms con resultados idénticos, y los timeouts ya no se ven como 0 resultados."
lang: es
translationKey: largest-tenants-timeouts
kind: work
context: "SaaS B2B de EE. UU."
role: "Ingeniero backend y full-stack"
period: "2025"
stack: [TypeScript, Node.js, MongoDB, Search index]
outcome: "Queries de lista y conteo en las cuentas más grandes: de unos 15 s a 235 ms, mismos resultados, y timeouts reportados como timeouts."
readouts:
  - { value: "15 s → 235 ms", label: "queries de lista y conteo en las cuentas más grandes", selfReported: true }
  - { value: "Roto → funcional", label: "filtros por atributos personalizados donde eran inutilizables", selfReported: true }
flow:
  caption: "Cada paso se podía desplegar solo, y cada uno tenía regreso al comportamiento anterior."
  steps:
    - { label: "Filtro contains", note: "Una regex sin ancla recorría colecciones completas" }
    - { label: "Búsqueda wildcard", note: "La atiende un search index, fallback todo o nada" }
    - { label: "Atributos personalizados", note: "Wildcard index y un guard de límite de escaneo" }
    - { label: "Índice de tamaño fijo", note: "Plan por etapas, primer PR inerte" }
    - { label: "Timeouts honestos", note: "Un filtro que expira lo dice" }
order: 1
featured: true
---

## Contexto

Trabajo en un producto SaaS B2B (empresa de EE. UU., yo estoy en remoto) donde los clientes guardan conjuntos muy grandes de registros de contactos en un CRM. Las cuentas más grandes tienen cientos de miles de registros. Cada pantalla que lista, cuenta o filtra esos registros pasa por la misma capa de queries, así que una query lenta ahí es un producto lento justo para los clientes que más importan.

## El problema

Tres síntomas, una sola raíz.

- Un filtro "contains" (buscar registros cuyo campo incluye cierto texto) tardaba unos 15 s en las cuentas más grandes.
- Los filtros por atributos personalizados no funcionaban en algunas cuentas de producción. Expiraban.
- Cuando un filtro expiraba, la pantalla mostraba "0 resultados". Un cliente podía leerlo como "nadie coincide" y actuar con base en eso.

La raíz era la misma en los dos primeros. El filtro contains era una expresión regular sin ancla, y una base de datos no puede usar un índice normal para eso. Lee la colección. En una cuenta chica nadie lo nota. En las más grandes es toda la petición.

## Restricciones

- Sin migración de datos riesgosa. No quería reescribir ni mover datos de clientes para arreglar una ruta de lectura.
- Resultados idénticos. Una respuesta más rápida que difiere de la anterior es un bug, no una mejora.
- Tenía que degradar con seguridad. Si la ruta nueva fallaba por cualquier razón, el cliente debía recibir el comportamiento anterior.
- Un search index que crece con cada atributo personalizado nuevo ya era un problema de capacidad, así que no podía arreglar lo primero empeorando eso.

## Qué hice

**Filtros contains.** Saqué los predicados contains de las expresiones regulares y los moví a queries wildcard atendidas por un search index. La ruta nueva es todo o nada: o todos los predicados del filtro los puede atender el search index, o la petición completa se va por la ruta anterior. Una respuesta mixta, con la mitad de los predicados de un motor y la mitad del otro, es como se cuelan resultados que difieren sin que nadie lo note. Evité mezclar por esa razón.

**Filtros por atributos personalizados.** Agregué un wildcard index y un guard en la capa de queries. El guard decide, por filtro, si es seguro ejecutarlo. Atiende el filtro siempre que al menos un grupo acotado de predicados esté por debajo de un límite de escaneo, porque ese grupo reduce el trabajo antes de que corran los predicados caros. El guard existe para que un filtro que nada acota no corra sin control. Subir los timeouts en su lugar escondería el problema y haría que el filtro de un cliente sea la latencia de todos.

**Un índice de atributos de tamaño fijo.** El diseño de índice existente agregaba entradas conforme los clientes creaban atributos, un problema de capacidad en cámara lenta. Diseñé un reemplazo cuyo tamaño no depende de cuántos atributos existan, y lo entregué como un plan por etapas en varios pull requests. El primero solo agregó campos inertes y un índice de reparación. No cambió ningún comportamiento, lo que lo hizo lo más barato posible de revisar, desplegar y, si hacía falta, revertir. Las etapas posteriores se apoyan en él. En cada etapa evalué la capacidad de construcción de índices antes de empezar, porque construir un índice en las cuentas más grandes ya es carga por sí mismo.

**Timeouts.** Ahora un filtro que expira dice que expiró. "0 resultados" es una afirmación sobre los datos; un timeout es una afirmación sobre el sistema, y la pantalla no debe confundirlas.

## Resultado

En peticiones de lista y conteo de las cuentas más grandes, el tiempo de respuesta bajó de unos 15 s a 235 ms, con resultados idénticos. Los filtros por atributos personalizados pasaron a ser utilizables en cuentas donde antes no lo eran. Las dos cifras son mediciones mías y no han sido auditadas de forma independiente.

Cuando un cliente llega a un límite, ahora ve un mensaje de timeout en lugar de una tabla vacía.

## Qué haría diferente

Escribiría la verificación de equivalencia antes de la primera optimización, no durante. Fui comparando resultados viejos y nuevos sobre la marcha, pero una prueba permanente que corra ambas rutas con los mismos filtros y falle ante cualquier diferencia habría resuelto dudas antes y seguiría protegiendo el código hoy.

También pondría el mensaje de timeout en el primer cambio, no en el último. Durante un tiempo arreglé la velocidad y dejé el engañoso "0 resultados", y de los dos síntomas ese era el más dañino.

## Mi parte

Encontré el problema a partir del comportamiento en producción, localicé la causa raíz, tomé las decisiones de diseño (fallback todo o nada, la regla del límite de escaneo, el orden de las etapas) y fui responsable del despliegue. Parte del código lo escribió un agente de código a partir de mis especificaciones. Yo especifico, acoto, reviso y verifico, y las decisiones de producción son mías. Artículos relacionados: [Por qué un filtro contains tardaba 15 segundos](/es/blog/why-a-contains-filter-took-15-seconds/), [Cambia un índice por etapas: que el primer PR no haga nada](/es/blog/stage-an-index-change/) y [Nunca dejes que el input elija los operadores de la query](/es/blog/never-let-input-choose-query-operators/).
