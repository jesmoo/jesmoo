---
title: "Especificar, restringir, revisar, verificar: trabajar con un agente de código"
description: "Cómo trabajo con agentes de código: spec escrita, restricciones explícitas, revisión del diff y checks que defino antes, más un bug que pasó los checks."
lang: es
translationKey: specify-constrain-review-verify
pubDate: 2026-12-13
tags: [ai, workflow, testing, code-review]
caseStudy: es/agent-tooling
---

Trabajo con agentes de código en cuatro pasos: escribo la spec, escribo las restricciones, leo el diff y corro checks que definí antes de que el agente empezara. Un agente de código escribió parte del código que entrego, y yo soy dueño de las decisiones de producción que contiene. Ese código no lo escribí a mano y no voy a presentarlo como si lo hubiera hecho.

No hago ninguna afirmación de productividad aquí. No he medido una, y desconfío de las que leo.

## Especificar

Una spec es un contrato para alguien que no me puede hacer preguntas. Para una unidad delegada en mi propio tooling tiene siempre las mismas partes:

```txt
Unidad: un archivo, ruta dada.
Imports: exactamente estos módulos, nada más.
Comportamiento: entradas, salidas, cada código de error y cuándo se lanza.
No agregar: validaciones, logs, opciones o exports que no estén listados.
Tests (el agente debe hacerlos pasar):
  1. ...
  2. ...
```

La línea "no agregar" existe por un hábito que medí. Le di a un modelo local una spec de nueve líneas y regresó con dos validaciones que nunca pedí. Los agentes llenan el silencio con extras plausibles. Cada extra es superficie que ahora tengo que revisar y mantener, así que la spec dice qué dejar fuera.

La lista de tests es parte de la spec, no un añadido. Una unidad sin una lista de tests que yo pueda comprobar no es una unidad que delegue.

## Restringir

Las restricciones son las decisiones que no quiero que tome el agente. En trabajo de producción han sido siempre las mismas pocas cosas:

- Un comportamiento nuevo sale detrás de un flag, y el default se declara en el resumen.
- Una migración de datos es dry-run por defecto, aditiva y segura de correr dos veces.
- Un cambio riesgoso lleva una línea "Risk" en el resumen que dice qué podría salir mal.
- Un seguimiento queda escrito como ticket en lugar de olvidarse.

En mi propio tooling las restricciones son más estrictas y están escritas donde el agente las lee: ninguna API key, solo CLIs oficiales, ningún cuerpo de archivo regresa a la sesión principal, una política de rutas que rechaza secretos y directorios del sistema antes de que corra cualquier proveedor. Están en un archivo de reglas que el agente carga al inicio, y una regla de lint impone la dirección de dependencias entre capas, de modo que una violación rompe un check en vez de depender de que yo la note.

## Revisar

Leo el diff. Suena obvio, y mi propia herramienta tuvo que cambiar para que fuera cierto. Cuando otro modelo escribe un archivo mediante una llamada a una herramienta, el archivo nunca aparece en la vista de diff del editor y nada me invita a mirarlo. Por eso cada reporte de la herramienta de delegación termina con el comando `git diff` exacto de lo que escribió. La revisión es un paso que el sistema me entrega, no uno que tengo que acordarme de dar.

En trabajo de producción la revisión tiene una segunda mitad. Corro el cambio en un ambiente de verificación, no solo lo leo. Para cualquier cosa que toque datos, corro el dry run contra producción y leo la lista de lo que cambiaría, registro por registro, antes de la corrida real.

## Verificar

El type checker y el linter prueban que algo compila. No dicen nada sobre si está bien. Este es el ejemplo que me lo enseñó, de mi propio tooling.

Le pedí a un modelo un componente de saludo pequeño. La spec era corta y clara. La primera corrida pasó el type checker y el linter. Falló sus tests. El código hacía esto:

```ts
function greeting(name?: string) {
  return `Hola, ${name?.trim() ?? "amigo"}`;
}
```

Con `name` en blanco, `trim()` devuelve un string vacío, y `??` solo reemplaza `null` y `undefined`. La salida era "Hola, " sin nada después de la coma. Es una línea plausible que parece correcta, compila y falla justo en el caso que un usuario va a encontrar. Solo el test que pasaba un nombre en blanco lo atrapó. En la segunda corrida quedó arreglado y pasaron los tres tests.

Por eso cada check tiene un trabajo distinto:

| Check | Qué prueba |
|---|---|
| Type checker | el código compila contra los tipos del repo |
| Linter | el código sigue las reglas del repo |
| Mi lista de tests | el código hace lo que pedí en los casos que me importan |
| Mi revisión del diff | el código no hace cosas que no pedí |

Ninguno reemplaza a otro. Los tests son el juez, y yo escribo la lista antes de que el agente escriba el código.

También tengo una regla de reintento: un reintento con los diagnósticos citados, y luego escalar a un modelo más fuerte o hacerlo yo. Con una spec así de pequeña, el modelo local pasaba en el primer intento más o menos una corrida de cada tres. Ese número sale de tres corridas, así que tómalo como una pista, no como una estadística.

## En el trabajo

El mismo ciclo aplicó al trabajo de producción. Yo elegí qué construir, encontré el problema en producción, escribí las restricciones, y luego revisé y verifiqué en un ambiente de verificación lo que produjo un agente de código en segundo plano. Fui dueño de los seguimientos. Los resúmenes que adjunto a un cambio llevan el default del flag y la línea de riesgo, porque la siguiente persona que los lea puede ser yo dentro de seis meses.

## Qué haría diferente

Escribiría la lista de tests antes que la spec, siempre. Cuando escribía primero la spec, tendía a describir el código que imaginaba y los tests seguían al código. Cuando van primero los tests, la spec describe comportamiento.

Mediría más. Para la herramienta de delegación planeé dos semanas de medición para saber si ahorra tokens, con un umbral por debajo del cual la borro. Esa fase no ha empezado, así que hoy la respuesta honesta a "¿ahorra algo?" es que no lo sé.

Y dejaría de revisar cada línea con la misma atención. Un mapper con lista de tests merece un vistazo y una corrida en verde. Un cambio que toca dinero o permisos merece una lectura lenta y un dry run. El esfuerzo de revisión debería seguir al riesgo, y todavía lo estoy calibrando.

El tooling detrás de esto está descrito en el caso de estudio [Herramientas para agentes](/es/work/agent-tooling/).
