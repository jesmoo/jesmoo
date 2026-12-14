---
title: "Por qué un filtro contains tardaba 15 segundos"
description: "Una regex sin ancla no puede usar un índice normal, así que escanea. Cómo la moví a un search index wildcard con un fallback que nunca mezcla motores."
lang: es
translationKey: why-a-contains-filter-took-15-seconds
pubDate: 2026-12-13
tags: [databases, performance, mongodb, search]
caseStudy: es/largest-tenants-timeouts
---

Un filtro "contains" tardaba unos 15 segundos en nuestras cuentas más grandes porque era una expresión regular sin ancla, y una base de datos no puede usar un índice normal para responder una así. Lee cada documento y prueba cada uno. Moví esos predicados a queries wildcard sobre un search index, dejé la ruta anterior como fallback todo o nada, y las mismas peticiones bajaron a unos 235 ms con resultados idénticos (medición mía).

## Qué hacía la base de datos

Toma un filtro como "name contiene `ann`". En términos de MongoDB, es una regex sin ancla:

```js
// Simplificado. Coincide con "ann" en cualquier parte del string.
db.contacts.find({ accountId, name: { $regex: "ann", $options: "i" } });
```

Un índice B-tree está ordenado por el inicio del string. Puede responder "empieza con `ann`" saltando a una posición. No puede responder "contiene `ann`", porque la coincidencia puede estar en cualquier parte de cualquier valor, así que no hay posición a donde saltar. La opción case-insensitive lo empeora, porque el planner no puede usar igual los límites del índice.

Se puede ver sin adivinar. Corre la query con `explain("executionStats")` y compara dos números:

```js
const plan = await db.contacts
  .find({ accountId, name: { $regex: "ann", $options: "i" } })
  .explain("executionStats");

// Simplificado: lee estos dos campos.
// plan.executionStats.totalDocsExamined
// plan.executionStats.nReturned
```

Si `totalDocsExamined` es enorme y `nReturned` es pequeño, estás pagando un escaneo. La igualdad por `accountId` reduce el trabajo a una sola cuenta, y por eso las cuentas chicas iban bien. En una cuenta con cientos de miles de registros, reducir a la cuenta no reduce nada.

## Otras opciones, y por qué convienen menos

**Un servidor más grande o un timeout más largo.** Mueve el precipicio y hace que el filtro de un cliente sea la latencia de todos. No resuelve la causa.

**Anclar la regex.** "Empieza con" es rápido, pero cambia el producto. Los clientes pidieron contains. No sirve, porque una respuesta más rápida a otra pregunta no es un arreglo.

**Una columna nueva con tokens pre-separados.** Requiere una migración de datos en las colecciones más grandes y un cambio en la ruta de escritura para mantener los tokens al día. Es mucho riesgo para un problema de lectura. Demasiado pesada para un primer paso.

**Una query wildcard sobre un search index.** El search index puede responder coincidencias de subcadena sin leer cada documento, y no exigía tocar los datos almacenados. Esta fue la que usé.

## La decisión de diseño que importó: todo o nada

Un filtro casi nunca es un solo predicado. Son varios, combinados. El diseño tentador es mandar cada predicado al motor que mejor lo maneje y luego unir los resultados. Lo evité. Si el predicado A va al search index y el B va a la base de datos, los dos motores pueden discrepar en los bordes: cómo se normaliza el texto, cómo se pliegan las mayúsculas y qué tan frescos están los datos. El resultado combinado puede diferir del anterior de formas que nadie nota hasta que lo nota un cliente.

Entonces la regla es todo o nada. O todos los predicados de la petición los puede atender el search index, o la petición entera se va por la ruta anterior:

```ts
// Simplificado.
async function findContacts(filter: Filter): Promise<Page> {
  if (canServeEntirelyFromSearch(filter)) {
    try {
      return await searchPath(filter);
    } catch (err) {
      recordFallback(err); // métrica y un warn con código, sin valores en el mensaje
    }
  }
  return legacyPath(filter);
}
```

De esa forma salen tres propiedades.

1. **Los resultados son idénticos por construcción.** Una petición la responde un solo motor.
2. **Si falla la ruta nueva, se pierde velocidad, no corrección.** El cliente recibe el comportamiento anterior.
3. **El fallback es observable.** Si la ruta nueva empieza a fallar para una clase de filtros, un contador lo muestra. Un fallback que nadie ve es una regresión que descubres por un ticket de soporte.

`canServeEntirelyFromSearch` es conservadora a propósito. Un tipo de predicado que no conoce hace que devuelva false. Ampliar el conjunto de formas soportadas es un cambio seguro e incremental. Reducir un conjunto demasiado amplio después de que los clientes dependen de él, no.

## Verificar la equivalencia

"Resultados idénticos" es una afirmación, así que hay que probarla como tal: corre ambas rutas con los mismos filtros sobre la misma cuenta y compara los identificadores devueltos, los conteos y el orden de una petición ordenada. Una diferencia es un hallazgo. No des por hecho que la ruta anterior tiene la razón; revisa cuál de las dos coincide con lo que dice el filtro.

## Qué haría diferente

La comparación de equivalencia debería ser una prueba, no un script que se corre a mano: una que corra en CI contra una cuenta con datos de prueba y falle ante cualquier diferencia. Una verificación manual demuestra que el código estaba bien el día que la corriste. Una prueba sigue demostrándolo.

Además dejé el síntoma que ve el usuario para después. Mientras el filtro era lento, un timeout se mostraba como "0 resultados", que es peor que ser lento porque parece una respuesta. Eso merecía un arreglo en el primer cambio, no en el último. La historia completa, incluido cómo se hicieron seguros los filtros por atributos personalizados y por qué el primer cambio de índice se desplegó sin hacer nada, está en el caso de estudio: [Cómo arreglé los timeouts en las cuentas más grandes de un SaaS B2B](/es/work/largest-tenants-timeouts/).
