---
title: "Agentes siempre activos entre una compuerta y un efecto deterministas"
seoTitle: "Agentes siempre activos: compuerta y efecto"
description: "Unos veinte agentes programados corren solos: un script decide si hay trabajo, otro hace el paso irreversible y un Worker detecta el silencio."
lang: es
translationKey: always-on-agents
kind: personal
context: "Automatización personal"
role: "Diseño, operación y revisión"
period: "Dic 2026 a la fecha"
stack: [Python, TOML, launchd, Hermes Agent, Cloudflare Workers, D1, TypeScript]
outcome: "Unos veinte agentes programados corren solos; un script filtra cada llamada al modelo y ejecuta cada paso irreversible."
readouts:
  - { value: "88%", label: "corridas programadas sin trabajo, medidas antes de la compuerta", selfReported: true }
  - { value: "30 min", label: "de silencio del latido antes de que el Worker externo lance una alerta", selfReported: false }
  - { value: "20", label: "bots programados en el repositorio", selfReported: false }
flow:
  caption: "Todos los bots tienen la misma forma. El modelo va en medio y ni empieza ni termina el trabajo."
  steps:
    - { label: "Compuerta", note: "Un script imprime una huella del trabajo. Vacía significa saltar." }
    - { label: "Agente", note: "Corre solo si la huella cambió, con un rol y un modelo propios." }
    - { label: "Efecto", note: "Merge, borrado o creación: un script que revisa cada condición otra vez." }
    - { label: "Latido", note: "Un Worker avisa si la máquina calla más de 30 minutos." }
order: 7
---

## Contexto

Es un proyecto personal que corre desde diciembre de 2026. Es un conjunto de agentes siempre activos construido sobre el runtime Hermes Agent. Vigilan repositorios y colas de trabajo, revisan y corrigen pull requests, hacen merge de los que cumplen todas las condiciones, convierten tickets en tarjetas para otros agentes y mandan un resumen diario. Corre en una sola máquina en mi casa. Tiene semanas de operación.

## El problema

Quería agentes trabajando todo el día sin tres fallas: gasto que yo no elegí, una acción irreversible tomada con una suposición mala y un fallo que nadie ve. El primero apareció en la primera semana. Medí las corridas programadas y el 88% terminaba sin nada que hacer. Aun así gastaban unos 25 millones de los cerca de 30.5 millones de tokens diarios, porque el modelo tenía que leer el estado y concluir que no había nada pendiente.

## Restricciones

- Una sola máquina personal, programada con el planificador del sistema. Si se duerme o pierde conexión, nadie más se entera.
- El acceso a modelos viene de dos suscripciones con cuota, no de un presupuesto de API medido.
- No hay nadie presente cuando corre un job. Lo que imprime llega directo a un canal de chat.
- El código compartido tiene que correr en dos versiones de Python: el intérprete del sistema es viejo y el runtime trae uno nuevo.
- Un merge o un borrado no se deshacen pidiendo perdón.

## Qué hice

A cada bot le di la misma forma: compuerta, agente, efecto determinista.

**La compuerta** es un script. Imprime una huella del trabajo, por ejemplo la lista de pull requests cuyo último commit no tiene una revisión real. Salida vacía significa saltar. La misma huella no se vuelve a procesar durante un día salvo que cambie. Si la compuerta no alcanza el host del código, se salta en silencio en vez de despertar al modelo. Un candado por compuerta evita que un webhook y el temporizador por hora atiendan el mismo commit dos veces.

**El agente** corre solo cuando la huella es nueva. Los roles (revisor, constructor, triage) son perfiles con su modelo, su nivel de esfuerzo y su respaldo. Cuando necesita una decisión mía, escribe un borrador en un registro en vez de preguntar en el canal, y una pregunta ya respondida no se vuelve a hacer.

**El efecto** es un script siempre que se puede. Hacer merge de un pull request es un programa simple con una lista de condiciones: no es borrador, sin conflictos, checks en verde, una revisión real del commit exacto, sin cambios pedidos, sin hilos abiertos y sin hallazgos de secretos. El agente no puede hacer merge por su cuenta, y un guard de push en los clones de los agentes solo deja pasar ramas con prefijo de agente.

Consideré dos alternativas. Un prompt que dice "responde SILENT si nada cambió" es lo que tenía, y es lo que quemaba los tokens. Un modelo chico como verificador sigue siendo una llamada no determinista antes de cada corrida. Un script era más barato y se podía probar, así que lo elegí.

Alrededor hay varias piezas. Un guardián de cuota pausa el trabajo con modelo solo cuando se acaban las dos cuotas. Un script de deploy valida, corre las pruebas en las dos versiones de Python, sincroniza y luego reconcilia los jobs programados; por defecto es un dry run y respalda todo lo que sobrescribe. Cada decisión que toma un bot tiene su fixture de prueba.

La última pieza es un Worker chico de Cloudflare con dos funciones. Recibe webhooks del host del código, verifica la firma y guarda solo los campos necesarios para elegir un job (nunca títulos, cuerpos ni diffs); la máquina los jala cada dos minutos y el job se despierta al momento en vez de esperar al poll por hora. También guarda el interruptor de hombre muerto: un watchdog lanzado por el planificador del sistema manda un latido cada diez minutos, y un cron trigger del Worker avisa cuando el último latido tiene más de 30 minutos, y otra vez cuando regresa. El watchdog está a propósito fuera del runtime de los agentes, y la alerta está a propósito fuera de la máquina.

## Resultado

- Unos veinte bots programados corren sin mí. Cada uno tiene su compuerta, y los que gastan tokens están marcados para que el guardián de cuota pueda pausarlos.
- La compuerta resuelve el problema del 88% por construcción: una corrida sin trabajo ya no arranca un modelo. No he vuelto a medir el total diario de tokens, así que no reporto un ahorro.
- Hacer merge, borrar y crear tarjetas son scripts con pruebas.
- Una máquina callada genera una alerta desde otro lugar.

## Qué haría diferente

Escribiría la compuerta antes que el agente en cada bot nuevo, no después de la primera semana ruidosa. Haría que el Worker se niegue a arrancar sin su destino de alertas: en su primera versión el interruptor podía registrar un latido faltante pero no avisarlo hasta que yo configuraba ese secreto. Y no leería como texto la marca de "nada que reportar" del agente. El runtime la cambiaba por un aviso en una de sus rutas, y tres de esos avisos llegaron al canal de alertas antes de que los mapeara de vuelta. Un código de salida estructurado es el contrato correcto.

## Mi parte

Diseñé el patrón, decidí qué es script y qué es agente, escribí las condiciones de guarda y definí lo que los agentes nunca pueden hacer. Un agente de código escribió parte del código y de las pruebas. Yo especifico, acoto, reviso y verifico, y respondo por las decisiones sobre qué corre sin supervisión. El runtime no lo escribí yo.
