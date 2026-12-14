---
title: "NeuroReel: un arnés de investigación que se niega a inventar resultados"
seoTitle: "NeuroReel: un arnés que no inventa resultados"
description: "Un CLI y servidor MCP local sobre un modelo de codificación cerebral, hecho para que cada salida diga qué es y nada prometa predecir rendimiento."
lang: es
translationKey: neuroreel
kind: personal
context: "Prototipo de investigación"
role: "Diseñador y único desarrollador"
period: "Dic 2026"
stack: [Python, uv, PyTorch, MCP, import-linter, pytest, mypy, ruff]
order: 8
outcome: "CLI y servidor MCP funcionales, con procedencia en cada predicción y una lista de revisión pública y versionada para guiones."
readouts:
  - { value: "35 a 38 veces", label: "inferencia de video vs. tiempo real, laptop Apple silicon (36 GB)", selfReported: true }
  - { value: "22 hallazgos", label: "primera ronda de revisión: 16 corregidos, 2 parcialmente, 4 diferidos", selfReported: false }
  - { value: "6 de 6 defectos", label: "hallados en la revisión del analizador de guiones, todos corregidos", selfReported: false }
flow:
  caption: "Una capa de aplicación detrás de dos entradas. La inferencia pasa primero por el control de admisión."
  steps:
    - { label: "Llamada por CLI o MCP", note: "Ambas entradas (CLI y MCP) llaman a los mismos servicios de aplicación." }
    - { label: "Control de admisión", note: "Se rechaza si otra app está capturando o hay poca memoria libre." }
    - { label: "Puerto del encoder", note: "Modelo real por defecto; el mock hay que pedirlo por nombre." }
    - { label: "Registro de procedencia", note: "Hash de entrada, revisión del modelo, dispositivo, versiones, bandera simulated." }
    - { label: "Resultado pequeño", note: "Rutas de archivos y estadísticas, nunca la matriz completa." }
---

## Contexto

NeuroReel es un prototipo de investigación sin fines comerciales. Envuelve TRIBE v2, un modelo de codificación cerebral publicado que predice la respuesta cortical promedio de una población ante video, audio y texto. El código y los pesos del modelo tienen licencia CC BY-NC 4.0, así que el proyecto es solo para investigación y nunca lo presento como producto. Lo construí en diciembre de 2026 como un repositorio independiente, con una herramienta de línea de comandos y su propio servidor MCP.

La pregunta de fondo es acotada: ¿una respuesta cortical predicha aporta algo para predecir el rendimiento de un video corto? Nadie ha mostrado que sí. El proyecto existe para construir el arnés de medición y, si la respuesta es que no, dejarlo registrado.

## El problema

Las herramientas que califican contenido con etiquetas "cerebrales" son fáciles de hacer y difíciles de defender. El modelo produce un vector de 20,484 valores por segundo sobre una superficie cortical estándar. No es una medición de ninguna persona y no tiene un vínculo validado con atención, emoción o retención. Una herramienta que convierte esos números en un "puntaje de engagement" está inventando un significado.

Entonces el problema de ingeniería no era solo correr un modelo multimodal de varios gigabytes en una laptop. Era construir una herramienta donde la afirmación equivocada sea difícil de hacer por accidente.

## Restricciones

- Licencia no comercial del modelo: no se versionan los pesos y no hay enfoque comercial.
- Una sola máquina Apple silicon con 36 GB de memoria unificada, compartida con una app de tiempo real en la misma máquina que también usa la GPU.
- La inferencia tarda minutos en un clip corto, así que dos llamadas nunca deben cargar el modelo a la vez.
- Sin datos de personas reales y sin scraping.
- Cualquier cliente MCP debe poder llamarlo, sin generar una factura de API propia.

## Lo que hice

**Guardrails como código.** Escribí las reglas científicas en un registro de decisión y luego las hice cumplir. Cada predicción lleva su procedencia y una bandera `simulated`. Una inferencia real que falla es un error, nunca un respaldo silencioso a un mock. El encoder mock existe para trabajo de UI y pruebas, solo se elige en la raíz de composición y cada entrada imprime que su salida es simulada. Las regiones cerebrales llevan etiquetas anatómicas y nada más. Las comparaciones A/B muestran diferencias, no un ganador. La predicción de rendimiento sigue desactivada hasta que corra un experimento de validación y su reporte, incluso si es negativo, quede en el repositorio.

**Puertos y adaptadores en Python.** Los puertos son clases `typing.Protocol`, los casos de uso son servicios pequeños con un solo `execute`, y torch y el modelo se importan de forma lazy dentro de un único adaptador. Los contratos de import-linter rompen el build si el dominio importa infraestructura. La entrada MCP llama a los mismos servicios que el CLI en vez de copiarlos.

**Control de admisión.** Antes de cargar el modelo, la herramienta revisa si la otra app local está capturando y si la memoria libre supera un mínimo, y toma un lock de archivo a nivel de máquina. Preferí rechazar en vez de encolar porque una cola le esconde el costo a quien llama.

**Hacerlo correr en la laptop.** El runtime original asume CUDA, así que lo parché para la GPU de Apple y registré cada parche. La equivalencia con las salidas originales no está verificada, y lo digo.

**Un analizador de guiones y hooks.** Aparte del modelo, agregué un revisor de guiones de video. El asistente que llama contesta un conjunto de preguntas sobre el guion y cita el texto palabra por palabra. La herramienta rechaza cualquier cita que no esté en el texto, convierte cada cita en un tiempo con una velocidad de habla declarada, y devuelve el porcentaje de revisiones aplicables que el guion cumple. La rúbrica es pública y versionada, cada revisión tiene un grado de evidencia, y no corre ningún modelo dentro de la herramienta. Cada superficie dice que el porcentaje es cobertura de una lista de revisión, no un pronóstico.

## Resultado

El CLI y el servidor MCP funcionan. La inferencia real corre para audio, video y texto, a unas 35 a 38 veces el tiempo real para video en la máquina de 36 GB, así que un reel de un minuto tarda bastante más de media hora. Las rondas de revisión dieron 22 hallazgos en la primera fase (16 corregidos, 2 parcialmente, 4 diferidos), cuatro detalles menores en el modo texto y seis defectos en el analizador de guiones, todos corregidos.

Lo que no ha hecho: validar nada. El dashboard, el cerebro 3D y el modelo de predicción están planeados, no construidos, y el proyecto no está desplegado. No hago ninguna afirmación sobre engagement y no hay datos de personas reales.

## Qué haría diferente

Ligaría el caché de predicciones a la revisión del modelo desde el principio. Hoy no lo está, así que actualizar el modelo exige recalcular a mano con una bandera de fuerza, algo que documenté en lugar de arreglar. También verificaría el mapeo entre el inicio de cada segmento y el tiempo del estímulo con un estímulo de inicio conocido antes de construir nada encima de esa temporalidad.

## Mi parte

Diseñé la arquitectura, los guardrails y la rúbrica, y tomé las decisiones sobre licencia, admisión y lo que la herramienta se niega a decir. Un agente de código escribió parte del código bajo mis especificaciones. Yo especifiqué las unidades, las acoté con pruebas y contratos de importación, revisé el resultado y corrí las verificaciones yo mismo. Las decisiones son mías.

El post relacionado es [Lo que un modelo de codificación cerebral no te puede decir](/es/blog/what-a-brain-encoding-model-cannot-tell-you/).
