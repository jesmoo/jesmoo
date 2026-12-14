---
title: "Admission control para un LLM local compartido"
description: "Cómo evito que el trabajo por lotes ahogue a una app en tiempo real que comparte el servidor de modelo local: heartbeat, código de rechazo y abort."
lang: es
translationKey: admission-control-for-a-shared-local-llm
pubDate: 2026-12-13
tags: [llm, mcp, performance, architecture]
caseStudy: es/agent-tooling
---

Cuando dos clientes comparten un servidor de modelo local y uno de ellos es en tiempo real, el cliente por lotes tiene que negarse a correr mientras el otro está activo. Afinar el servidor no lo arregla: lo medí, y la petición en tiempo real seguía fuera de su presupuesto con todos los valores que probé. Lo que funcionó fue un archivo de estado pequeño que escribe la app en tiempo real y una compuerta en la ruta por lotes que lo lee antes de cada generación y durante ella.

Este es el diseño, los números que lo forzaron y lo que aun así salió mal.

## El escenario

Un `llama-server` (llama.cpp, Metal) corre un modelo mixture-of-experts de 30B, con unos 3B parámetros activos, cuantizado a 17.7 GB, en una Mac con 36 GB. Tiene dos slots. Lo usan tres clientes:

- Una app en tiempo real que necesita la primera frase de una respuesta en cerca de medio segundo.
- Una herramienta de delegación que manda unidades de código a una cadena de proveedores, y el último es este modelo local.
- Una UI web que abro a mano.

El servidor no tiene prioridad de peticiones. Planifica a nivel de batch, así que un segundo cliente que está haciendo prefill de un prompt largo detiene a todos los demás hasta que el prefill termina.

## Lo que medí

Todo esto sale de mi máquina, con el prompt de producción de la app en tiempo real, antes de fijar el diseño.

| Situación | Resultado |
|---|---|
| Petición en caliente, sola | primera frase p50 506 ms, p95 532 ms |
| Un segundo cliente solo haciendo decode | primera frase p95 649-735 ms |
| Prefill concurrente de 8.2K, batch 2048 | tiempo al primer token p50 4.4 s, p95 6.8 s |
| Prefill concurrente de 8.2K, batch 512 | tiempo al primer token p50 1.6 s, p95 1.7 s |
| Prefill de 32K solo | unos 100 s |

Bajar el batch de 2048 a 512 costó cerca de 6% del throughput de prefill y ayudó mucho. Aun así dejó la petición en tiempo real en 1.6 s. El único valor con el que una primera frase alcanzaba a salir durante un prefill fue un batch de alrededor de 32, que regala casi todo el throughput de prefill. Y aunque no hubiera prefill, un segundo cliente que solo generaba tokens rompía el presupuesto de 600 ms.

Las opciones eran:

1. Afinar el batch. Descartada: mejora el caso, no lo resuelve.
2. Correr un segundo servidor para el trabajo por lotes. Descartada: dos copias de 17.7 GB no caben en 36 GB junto con todo lo demás.
3. Agregar prioridades al servidor. No disponible: el servidor no las tiene, y quería mantener el runtime fijado y medido.
4. Negar el trabajo por lotes sobre el modelo compartido mientras la app en tiempo real está capturando. Elegida.

Dejé el batch en 512 de todos modos. Es barato y limita el daño cuando la admisión falla.

## El contrato

La app en tiempo real escribe un archivo de estado en cada cambio de estado, y cada 30 s mientras está activa. El archivo tiene tres campos:

```json
{ "captureActive": true, "since": "2026-12-13T10:00:00Z", "heartbeat": "2026-12-13T10:00:30Z" }
```

El lector es permisivo a propósito en una dirección. Archivo ausente, archivo ilegible, heartbeat vencido o `captureActive: false` significan "admitir". Un archivo activo y fresco significa "negar". El vencimiento es de 90 s, tres heartbeats perdidos: uno puede ser un event loop ocupado, tres es un proceso muerto. Un heartbeat del futuro cuenta como fresco.

Simplificado, la decisión es así:

```ts
type Status = { captureActive: boolean; heartbeat: string } | null;

function admit(status: Status, now: number) {
  if (!status || !status.captureActive) return { ok: true };
  const age = now - Date.parse(status.heartbeat);
  if (age > 90_000) return { ok: true }; // vencido: se trata como muerto
  return { ok: false, code: "busy", retryAfterSec: 300 };
}
```

El rechazo es un código estable con una pista de reintento, no un string de error. La sesión que llama escala según el código. `retryAfterSec` es solo una pista: la siguiente llamada vuelve a leer el archivo y decide de nuevo, así que nada guarda en caché una respuesta vieja.

No agregué más campos que esos tres: cada uno necesita un lector.

## Dónde vive la compuerta

La compuerta está solo en el proveedor local. Los proveedores en la nube de la cadena nunca tocan la GPU, así que no se bloquean, y un rechazo del eslabón local simplemente pasa la unidad al siguiente.

Corre primero en el pipeline: admisión, luego validación de la entrada, luego "¿el runtime está listo?", luego el chequeo de contexto y al final el caso de uso. Una petición inválida no debe esperar el health check de un servidor, y una rechazada no debe despertar un modelo dormido.

También corre durante el trabajo. Una generación vuelve a leer el archivo cada 2 s y aborta si la app en tiempo real empieza a capturar. Eso salió de una auditoría, no del plan: yo había pensado en "antes de la llamada", y una captura que empezara a media generación habría compartido la GPU el resto del tiempo.

## Lo que salió mal

**El primer criterio falló por 6 ms.** Fijé la meta de la petición en caliente en 500 ms. Con el prompt de producción de la app en tiempo real el p50 fue de 506 ms. Pasa (377-401 ms) solo si esa app mueve una instrucción JSON al bloque de sistema en caché. Es un cambio en la otra app, y lo dejé registrado como pendiente en lugar de ajustar la meta a escondidas.

**Un modelo dormido tumbó el servidor.** Dejé que el modelo durmiera tras 30 minutos de inactividad para regresar la memoria. Contar tokens en un servidor dormido hacía segfault en esa versión, así que la primera llamada tras la inactividad lo mataba. El arreglo fue despertarlo con una completion de un token antes de que cualquier otra cosa lo toque.

**El proceso también va bajo demanda.** El modelo duerme, pero también quería que el proceso desapareciera cuando nadie lo usa. Ahora un supervisor detiene el servidor cuando reporta que duerme y el archivo de estado no muestra captura activa. El costo es un arranque en frío cuando empieza la app en tiempo real: el modelo de 30B carga en 5-15 s desde el page cache, y esa app espera hasta 120 s al servidor en lugar de fallar.

## Qué haría diferente

Habría escrito el contrato del archivo de estado antes del primer benchmark, no después del segundo. Afiné flags que la compuerta volvió menos importantes de lo que pensaba.

También probaría la compuerta contra una sesión real activa más temprano. El rechazo y el abort están cubiertos con unit tests y un archivo de estado escrito a mano. El último paso del plan, observar memoria y latencia durante una sesión real, seguía sin registrarse en mi última revisión de septiembre, así que el diseño está probado en tests y en probes, todavía no en un uso real documentado.

Un archivo de estado es un contrato débil: sin versión de esquema y sin verificar quién lo escribe. Alcanza para un escritor y un lector en una sola máquina.

El sistema completo al que pertenece esto, con la cadena de proveedores y las reglas de quién puede llamar a qué, está en el caso de estudio [Herramientas para agentes](/es/work/agent-tooling/).
