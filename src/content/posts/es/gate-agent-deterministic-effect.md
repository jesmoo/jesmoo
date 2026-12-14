---
title: "Compuerta, agente, efecto determinista"
description: "Cómo corro agentes programados sin confiar en ellos: un script decide si hay trabajo, otro hace el paso irreversible y un Worker vigila la máquina."
lang: es
translationKey: gate-agent-deterministic-effect
pubDate: 2026-12-13
tags: [agents, automation, cloudflare, python, reliability]
caseStudy: es/always-on-agents
---

Pon el modelo entre dos scripts. El primero, la compuerta, decide si hay trabajo. El segundo, el efecto, hace todo lo que no se puede deshacer. El agente de en medio solo lee, piensa y propone.

Corro unos veinte agentes programados así, en una sola máquina personal. El patrón salió de una medición, no de un gusto: en la primera semana, el 88% de mis corridas programadas terminaban sin nada que hacer, y aun así gastaban unos 25 millones de los cerca de 30.5 millones de tokens diarios. Este post explica el patrón y la pieza externa que necesita. El proyecto completo está en el [caso de estudio](/es/work/always-on-agents/).

## La compuerta

Una compuerta es un script que imprime una huella del trabajo. Salida vacía significa que no hay nada que hacer, y el agente ni arranca. Esta es una versión simplificada para "pull requests sin una revisión real en su último commit":

```python
import hashlib, json, time

def fingerprint(prs):
    pending = sorted(
        (p["number"], p["head_sha"])
        for p in prs
        if not p["draft"] and not p["reviewed_on_head"]
    )
    if not pending:
        return ""
    return hashlib.sha256(json.dumps(pending).encode()).hexdigest()

def should_run(fp, last):
    if not fp:
        return False                      # no work
    fresh = time.time() - last.get("at", 0) < 86400
    return not (fp == last.get("fp") and fresh)   # same work, already handled
```

Tres detalles importan más que el código.

- Una huella sin cambios se salta, pero solo por un día. Si el agente se dejó algo, al día siguiente lo intenta otra vez.
- Una compuerta que no alcanza su fuente (el host del código está caído) se salta en silencio. Una compuerta que falla no debe despertar la parte cara.
- Un candado por compuerta. Un webhook y el temporizador por hora pueden dispararse para el mismo commit, y sin candado salen dos revisiones del mismo commit.

La compuerta es aburrida a propósito. No tiene modelo, es barata y puedo escribir una prueba para cada una de sus ramas.

## El agente

El agente corre solo cuando la huella es nueva, y recibe esa huella como punto de partida. Corre con un rol: revisor, constructor o triage. Cada rol es un perfil con su modelo, su nivel de esfuerzo y su respaldo, así que elegir modelo es configuración, no código.

Dos reglas lo mantienen contenido. Nunca me hace una pregunta en el canal: si necesita una decisión, escribe un borrador en un registro, y una pregunta ya respondida no se vuelve a hacer. Y nunca ejecuta por sí mismo el paso irreversible.

## El efecto

El efecto es donde estaría el daño, así que es la parte que quiero leer en un diff. Mezclar un pull request es un programa simple que revisa todas las condiciones en el momento de actuar:

```python
def can_merge(pr):
    return (
        not pr["draft"]
        and not pr["conflicts"]
        and pr["checks"] == "success"
        and pr["review_on_head"]            # a real review of this exact commit
        and not pr["changes_requested"]
        and pr["open_threads"] == 0
        and not pr["secret_findings"]
    )
```

El agente puede lograr que un pull request cumpla esas condiciones: arregla el check que falla, responde el hilo, resuelve el conflicto. No puede convencer al efecto de mezclar, porque el efecto no lee prosa. Además hay negaciones duras en la configuración del agente (sin push forzado, sin push a la rama principal) y un guard de push en los clones de los agentes que solo deja pasar ramas con prefijo de agente. Son cinturones por si un prompt se ignora.

Borrar una rama y crear una tarjeta para otro agente siguen la misma regla. Todo lo irreversible es un script con prueba.

## Por qué no solo un prompt

Primero probé la versión obvia: un agente programado cuyo prompt dice que responda una marca silenciosa cuando nada cambió. Funciona, y es caro, porque el modelo tiene que cargar el estado y razonar hasta llegar a "nada". Un modelo chico como verificador tampoco lo arregla. Sigue siendo una llamada antes de cada corrida, y puede equivocarse de forma distinta cada vez.

La compuerta gana en tres cosas: el costo crece con el trabajo real, el comportamiento se puede probar y la falla es "no hizo nada" en vez de "hizo algo raro".

## La parte que vive fuera de la máquina

Todas las protecciones de arriba corren en la misma máquina que los agentes. Si esa máquina se duerme, nadie se queja. Por eso una pieza chica vive en otro lado: un Worker de Cloudflare con un interruptor de hombre muerto.

Un watchdog lanzado por el planificador del sistema (no por el runtime de los agentes) manda un latido cada diez minutos. El Worker corre un cron trigger cada quince minutos y compara la hora del último latido con la actual:

```ts
// Simplified cron handler
const STALE_MS = 30 * 60 * 1000;

export default {
  async scheduled(_evt: ScheduledEvent, env: Env) {
    const beat = Number(await getState(env, "beat") ?? 0);
    const alerted = await getState(env, "alerted");
    if (Date.now() - beat > STALE_MS && !alerted) {
      await setState(env, "alerted", String(Date.now()));
      await notify(env, "No heartbeat for more than 30 minutes");
    }
  },
};
```

El endpoint del latido limpia la bandera y manda un mensaje más cuando la máquina regresa. Treinta minutos son tres latidos perdidos, así que un solo latido tardío no dispara la alerta. Lo importante de la ubicación es que quien vigila la máquina no depende de la máquina.

El mismo Worker también retransmite los webhooks del host del código. Verifica la firma, guarda solo los campos necesarios para elegir un job (nunca títulos, cuerpos ni diffs), y la máquina los jala cada dos minutos para despertar el job correcto al momento. Si el Worker cae, el poll por hora sigue funcionando.

## Qué haría diferente

Escribiría primero la compuerta en cada bot nuevo. Mi primera versión del patrón fue un prompt, y la compuerta llegó hasta que medí el desperdicio.

Haría que el Worker se niegue a arrancar sin su destino de alertas. En mi primera versión el interruptor registraba un latido faltante pero no podía avisarme hasta que configuré un secreto, o sea que parecía terminado y no lo estaba.

Y no usaría texto como contrato entre el agente y el planificador. El runtime cambió mi marca de "nada que reportar" por un aviso en una de sus rutas, y tres de esos avisos llegaron al canal de alertas antes de que los mapeara de vuelta. Un código de salida estructurado lo habría evitado.

Tampoco he vuelto a medir el total de tokens después de agregar las compuertas, así que no tengo un número de ahorro que darte. Solo el 88%, que es la razón de que existan.

El sistema completo, y qué es mío y qué escribió un agente de código, está en el [caso de estudio](/es/work/always-on-agents/).
