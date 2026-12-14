---
title: "Nunca dejes que el input elija los operadores de la query"
description: "Haz allowlist de los operadores permitidos, limita el tiempo en el servidor y acepta algunos 400 deliberados. Una práctica que he aplicado en producción."
lang: es
translationKey: never-let-input-choose-query-operators
pubDate: 2026-12-13
tags: [security, apis, databases, validation]
caseStudy: es/largest-tenants-timeouts
---

Si un endpoint de búsqueda deja que el JSON del cliente se vuelva parte de una query a la base de datos, el cliente elige los operadores, y eso es más poder del que un filtro necesita. Haz allowlist de los operadores y opciones que un cliente puede usar, pon un límite de tiempo en el servidor a cada query, y acepta que endurecer un endpoint existente va a romper a algunos clientes con un 400 deliberado.

Esto es práctica general, y la he aplicado en producción. Los ejemplos de abajo son genéricos y los escribí desde cero para este artículo.

## Qué sale mal

Muchas APIs aceptan un objeto de filtro y lo pasan casi directo a la base de datos, porque es cómodo:

```ts
// Antipatrón, simplificado.
app.post("/search", async (req, res) => {
  const rows = await db.items.find({ accountId, ...req.body.filter }).toArray();
  res.json(rows);
});
```

Ahora el cliente puede mandar `{ "name": { "$regex": "(a+)+$" } }`. Pueden pasar dos cosas. Un patrón con backtracking catastrófico quema CPU en cada documento. Un patrón que no puede usar un índice fuerza un escaneo completo de una colección grande. Cualquiera de los dos es una denegación de servicio que cuesta una sola petición barata para empezar. Operadores como `$where`, o una etapa de agregación que nunca pensaste exponer, lo empeoran.

La regex no es el problema de fondo. La forma de la query es una decisión del servidor, y el input solo debe llenar valores.

## La práctica, en cuatro partes

**1. Parsea hacia un vocabulario cerrado.** Define los operadores que soporta el endpoint y rechaza todo lo demás en la frontera.

```ts
// Simplificado. Un conjunto cerrado de operadores por tipo de campo.
const ALLOWED = {
  string: ["eq", "ne", "in", "startsWith", "contains"],
  number: ["eq", "ne", "gt", "gte", "lt", "lte", "in"],
} as const;

const clause = z.object({
  field: z.enum(FILTERABLE_FIELDS),
  op: z.string(),
  value: z.unknown(),
});
```

Aquí `contains` es un nombre de tu vocabulario, y tu código decide cómo ejecutarlo (con escape, acotado, o sobre un search index). El cliente nunca escribe una regex. El mapeo de nombre a query vive en el servidor.

**2. No aceptes opciones que no diseñaste.** Las banderas de una regex, un collation, un hint, un sort que ignora tus índices: cada uno es un control que el cliente no debería tener. Si una opción es útil, agrégala al vocabulario a propósito.

**3. Escapa el texto del usuario como dato.** Cuando un valor termina dentro de un patrón, escapa los metacaracteres para que un `.` o un `(` en un nombre sea un carácter y no sintaxis. También elimina una falla más silenciosa: input legítimo que contiene un paréntesis hace que la query dé error.

**4. Pon un límite de tiempo en el servidor.** Validar reduce la superficie, pero no vuelve barata cada query legal. Fija un tiempo máximo de ejecución en la query misma, para que la base de datos la detenga y no la paciencia del cliente:

```ts
// Simplificado. El límite es un valor de configuración con nombre.
const rows = await db.items
  .find(query)
  .maxTimeMS(config.queryBudgetMs)
  .toArray();
```

Luego maneja el timeout de forma explícita. Una query que agota el presupuesto debe devolver una respuesta clara de timeout, no una lista vacía. "Sin resultados" y "nos rendimos" son afirmaciones distintas, y una pantalla que muestra la primera cuando es cierta la segunda enseña a la gente a confiar en datos malos.

## El 400 deliberado

Endurecer un endpoint existente es un cambio incompatible para quien dependía del comportamiento laxo. Algunos de esos clientes usaban esa libertad de forma legítima, una integración de un socio o una herramienta interna. Tienes dos opciones: mantener la ruta laxa viva para siempre, o romperla a propósito y decirlo.

Yo prefiero romperla a propósito, con tres hábitos:

- **Devuelve un error preciso.** Un 400 que nombra el operador rechazado y lista los permitidos es un reporte de bug con el que el cliente puede actuar. Un "invalid request" genérico genera un hilo de soporte.
- **Documenta el cambio donde lo van a leer.** Ponlo en el changelog y en la descripción del pull request, con la ruta de migración para cada forma rechazada.
- **Encuentra a los clientes primero.** Busca en el código que controlas y, para clientes externos, revisa los logs de peticiones buscando los operadores que vas a rechazar, para saber a quién le van a empezar a fallar las peticiones.

Un 400 deliberado es barato. Un endpoint explotable no lo es, y un cambio incompatible accidental que nadie anunció es lo peor de ambos mundos.

## Compromisos que acepto

Una allowlist es menos flexible. Alguien va a pedir un operador que no está, y la respuesta es agregarlo al vocabulario con los límites que necesita, que es más trabajo que dejar pasar el string. Lo acepto. La flexibilidad que el servidor no puede razonar no es una característica.

El límite de tiempo también puede cortar una query lenta pero legítima. Para un endpoint interactivo ese es el resultado correcto, y el arreglo es un mejor índice o una ruta distinta, no un límite más largo. Cubrí un caso de eso en [Por qué un filtro contains tardaba 15 segundos](/es/blog/why-a-contains-filter-took-15-seconds/).

## Qué haría diferente

Empieza con la allowlist en cualquier endpoint nuevo que acepte filtros, porque el costo el primer día es un esquema pequeño y el costo después es un cambio incompatible con clientes a quienes perseguir.

También probaría los rechazos con el mismo cuidado que los casos aceptados. Una tabla de inputs hostiles (operadores anidados, arreglos enormes, patrones con backtracking, tipos inesperados) pertenece a la suite de pruebas, para que aflojar el esquema por accidente rompa una prueba. El trabajo de rendimiento relacionado está en el caso de estudio: [Cómo arreglé los timeouts en las cuentas más grandes de un SaaS B2B](/es/work/largest-tenants-timeouts/).
