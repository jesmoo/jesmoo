---
title: "Lo que un modelo de codificación cerebral no te dice de tu video"
seoTitle: "Lo que un modelo cerebral no dice de tu video"
description: "Un modelo de codificación cerebral predice una respuesta cortical promedio, no atención, emoción ni vistas. Cómo armé una herramienta alrededor de ese límite."
lang: es
translationKey: what-a-brain-encoding-model-cannot-tell-you
pubDate: 2026-12-13
tags: [machine-learning, research, python, guardrails]
caseStudy: es/neuroreel
---

Un modelo de codificación cerebral como TRIBE v2 predice la respuesta cortical promedio de una población ante un estímulo. No te dice qué siente quien lo ve, si presta atención ni cuántas personas lo verán hasta el final. Construí una herramienta local de investigación alrededor del modelo, y casi todo el trabajo fue lograr que ese límite sea imposible de olvidar.

## Qué entrega el modelo

Dado un video, audio o texto, TRIBE v2 devuelve una matriz con una fila por segundo y 20,484 columnas. Las columnas son vértices sobre una superficie cortical estándar. Cada valor es una señal de fMRI predicha para un sujeto promedio. Eso es todo.

De esa descripción se desprenden tres cosas.

- Es una predicción, no una medición. A nadie le escanearon el cerebro viendo tu clip.
- Es un promedio. No hay diferencias individuales ni un modelo de audiencia.
- La resolución temporal es de alrededor de un segundo, y la señal es lenta por naturaleza, así que el modelo incorpora un retraso hemodinámico en su salida. Todavía no he verificado el mapeo exacto entre el inicio de un segmento y el tiempo del estímulo con un estímulo de inicio conocido. Está listado como limitación en el repositorio.

## Lo que no te puede decir

El paso tentador es promediar algunos vértices, llamar al resultado "atención" o "engagement" y poner un número en un dashboard. El modelo no es un modelo de atención, engagement o emoción, y en mi herramienta ninguna región de la salida tiene un significado psicológico.

En concreto, la salida no te dice:

- si un hook funciona,
- si la gente seguirá viendo,
- si un corte es mejor que otro,
- nada sobre una persona en particular.

Si las respuestas predichas aportan algo para predecir el rendimiento de un video es una pregunta de investigación. Mi proyecto existe para probarlo, y puede que no encuentre nada. Un resultado negativo es aceptable, y el repositorio tiene un lugar para él.

## Cómo hice del límite parte de la herramienta

La documentación se ignora, así que convertí las reglas en comportamiento.

**Cada artefacto dice qué es.** Cada predicción se guarda con un registro de procedencia. Una versión simplificada:

```json
{
  "stimulus_sha256": "…",
  "model_revision": "…",
  "modalities": ["audio", "video"],
  "device": "mps",
  "simulated": false
}
```

La bandera `simulated` no es opcional. Existe un encoder mock para construir UI y pruebas sin esperar una inferencia de 35 minutos, y siempre escribe `simulated: true`. Cada respuesta del CLI y del MCP lo repite.

**Una falla es un error.** Si la inferencia real falla, la herramienta falla. Nunca cae al mock para devolver algo verosímil. En una herramienta de investigación, un respaldo silencioso es el bug más peligroso: produce un número que parece un resultado.

**Lo que invita a una mala lectura está apagado.** No hay etiquetas psicológicas en las regiones. Las comparaciones A/B muestran diferencias y no declaran ganador. La predicción de rendimiento sigue desactivada hasta que corra un experimento de validación, y su reporte se publica en el repositorio sea favorable o no.

**La licencia está dicha.** El código y los pesos del modelo son CC BY-NC 4.0, es decir, solo investigación no comercial. No versiono los pesos y no describo la herramienta como un producto.

## El revisor de guiones, y por qué es otra cosa

Aparte del modelo, la herramienta puede revisar un guion de video. El asistente que llama contesta una lista de preguntas sobre el guion y lo cita palabra por palabra. La herramienta rechaza cualquier cita que no esté en el texto, calcula el tiempo de cada cita con una velocidad de habla declarada y devuelve un porcentaje.

Ese porcentaje es cobertura de una lista de revisión: revisiones cumplidas entre revisiones aplicables. No es un pronóstico. La herramienta lo dice en cada superficie, porque un número con signo de por ciento invita a leerlo como probabilidad. La rúbrica es pública y versionada, cada revisión lleva un grado de qué tan buena es su evidencia, y no corre ningún modelo dentro de la herramienta. La predicción basada en el modelo cerebral no interviene.

```txt
revisiones aplicables: 12
cumplidas: 9
cobertura: 75%   # cobertura de una lista, no un pronóstico de vistas
```

El ejemplo es ilustrativo, no es salida de un guion real.

## Qué haría diferente

Escribiría el plan de análisis del experimento de validación antes que cualquier parte del arnés. Construí primero la herramienta y después el experimento. El caché todavía no está ligado a la revisión del modelo, así que una actualización del modelo exige recalcular a mano con una bandera de fuerza. Lo documenté en vez de arreglarlo.

También trataría antes el revisor de guiones como un proyecto aparte. Comparte repositorio y punto de entrada con el código del modelo, y los dos tienen problemas de honestidad distintos. El revisor se juzga por las citas de un revisor humano. El modelo se juzga por si su salida predice algo. Ponerlos bajo un mismo nombre hace más fácil que un lector los confunda.

El detalle de la arquitectura, el control de admisión y las rondas de revisión está en el caso de estudio: [NeuroReel](/es/work/neuroreel/).
