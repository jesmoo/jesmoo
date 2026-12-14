---
title: "Herramientas para agentes: una cadena de delegación y un CLI de deliberación"
seoTitle: "Herramientas para agentes de código"
description: "Dos herramientas propias: un servidor MCP que delega código con spec sin ahogar una app en tiempo real, y un CLI que somete planes a red team."
lang: es
translationKey: agent-tooling
kind: personal
context: "Herramientas personales"
role: "Diseño y mantenimiento; agentes de código escribieron parte del código"
period: "Sep-Dic 2026"
stack: [TypeScript, Node.js, MCP, llama.cpp, pnpm, Vitest]
outcome: "Delegación que se niega a tocar una GPU compartida cuando una app en tiempo real la necesita, y un CLI donde los modelos atacan planes."
readouts:
  - { value: "1.6 s vs 4.4 s", label: "tiempo al primer token con prefill de 8K, batch 512 vs 2048", selfReported: true }
  - { value: "235 unit tests", label: "del workspace de delegación, sin red ni modelo, unos 0.6 s", selfReported: false }
  - { value: "145 archivos de test", label: "en el CLI de deliberación, ninguno llama a un modelo real", selfReported: false }
flow:
  caption: "Una unidad delegada, de la spec a un reporte corto (simplificado)."
  steps:
    - { label: "Spec", note: "Un archivo, cada import, códigos de error, qué no agregar, lista de tests" }
    - { label: "Admisión", note: "El eslabón local se niega mientras la app en tiempo real captura" }
    - { label: "Cadena de proveedores", note: "Un intento por eslabón; un rechazo omitible pasa al siguiente" }
    - { label: "Checks", note: "tsc y eslint con la configuración del repo cliente" }
    - { label: "Reporte", note: "Máximo 1000 caracteres, más el comando git diff exacto" }
order: 6
---

## Contexto

Dos herramientas que construí para mí en otoño de 2026, alrededor de una pregunta: cómo usar varios modelos de IA en una sola máquina sin perder el control del costo, de la calidad ni de la máquina misma.

La primera es un workspace de pnpm con un servidor de modelo local y un servidor MCP enfrente, para que una sesión de código pueda pasar una unidad de un solo archivo, con spec, a una cadena de CLIs de proveedores. La segunda es un CLI de deliberación donde varios modelos planean, se atacan los planes, deciden y auditan, con cada documento guardado en disco. Los repositorios son privados, así que esta página cubre decisiones y mediciones, no código.

## El problema

La cadena de delegación tenía tres problemas a la vez. Una app en tiempo real en la misma Mac necesita una primera frase del mismo modelo local de 17.7 GB en medio segundo, y el servidor no tiene prioridad de peticiones: cualquier otro cliente que haga prefill deja esa petición en pausa todo el prefill (unos 10 s para 8K tokens y unos 100 s para 32K, en esta máquina). La ventana de uso de mi suscripción de código es el presupuesto escaso, así que un archivo delegado solo ahorra algo si lo que regresa es pequeño. Y solo CLIs oficiales: sin API keys y sin trucos con el login de una suscripción.

El CLI de deliberación atacaba otro problema. Un solo modelo que responde una decisión grande suena seguro tenga o no razón. Quería desacuerdo estructurado y un registro que pudiera auditar.

## Restricciones

- Ninguna API key en ningún lado. Toda llamada a un modelo pasa por un CLI oficial, con mi propia suscripción.
- La latencia de la app en tiempo real gana sobre cualquier trabajo por lotes. Es un requisito de correctitud, no una optimización.
- Los resultados de las herramientas se quedan en unos 300 tokens. El cuerpo de un archivo nunca regresa a la sesión que llama.
- Solo se delega lo que sea de un archivo, con spec y verificable por máquina. Todo lo demás se queda en la sesión principal.

## Qué hice

**Admission control en lugar de afinar.** Primero intenté volver seguro el compartir afinando el tamaño de batch. Con batch 512, el tiempo al primer token de la petición en tiempo real bajo un prefill concurrente de 8K fue de 1.6 s en p50, contra 4.4 s con batch 2048. Mejor, pero todavía lejos. Incluso un segundo cliente que solo hacía decode subía el p95 de la primera frase a 649-735 ms contra un presupuesto de 600 ms. Así que dejé de afinar y hice que el trabajo por lotes se negara. La app en tiempo real escribe un archivo de estado pequeño con un heartbeat. El eslabón local de la cadena se niega mientras está fresco y activo, y lo relee cada 2 s durante una generación para poder abortar. Los eslabones en la nube no se bloquean: nunca tocan la GPU. Un post explica el contrato.

**Cadena de proveedores con un intento por eslabón.** Un rechazo que se puede omitir (una cuota, un error del proveedor, una GPU ocupada) pasa la unidad al siguiente eslabón y queda nombrado en el reporte. Si todos se niegan, la sesión principal escribe el archivo. Descarté un proxy delante del cliente principal (reutilizaría el token de login de la suscripción) y cambiar de modelo a media sesión (deja un chat, no un agente).

**Verificación dentro de la herramienta.** El servidor escribe el archivo, corre el type checker y el linter con las configuraciones del repo cliente y devuelve un reporte corto que termina con el comando `git diff` exacto. Un archivo escrito por otro modelo no aparece en la vista de diff del editor, así que sin eso nada invitaría a revisarlo. Los checks prueban que compila, no que esté bien, por eso cada unidad delegable trae su lista de tests.

**Deliberación como pipeline.** Planes, un red team (cada plan contra cada crítico con tres lentes: alineación, factibilidad y supuestos), réplicas, una decisión, una auditoría hecha por los modelos que no decidieron, una revisión solo cuando una auditoría juzga la decisión insostenible, y opcionalmente un árbitro que escribe un veredicto. Los modelos aparecen como asesor A, B, C y un crítico nunca ve quién escribió el plan. Cada paso es un archivo en disco, así que una corrida se retoma y un paso viejo se detecta cuando cambian sus insumos. Las llamadas son razonamiento puro: herramientas apagadas, sin sesión guardada, un directorio de trabajo vacío.

## Resultado

El workspace de delegación tiene 235 unit tests que corren sin red ni modelo. Una cadena que prueba Codex primero corrió de punta a punta desde una sesión de código real, con los tests generados pasando. El CLI de deliberación tiene 145 archivos de test y ninguno lanza un CLI real de un proveedor.

No he medido si la delegación ahorra tokens de suscripción. Esa fase tiene un criterio de kill (menos de 15% y se borra la capa) y no ha empezado, así que no afirmo ningún ahorro. Además, un criterio falló: el p50 de la primera frase en caliente fue de 506 ms contra una meta de 500 ms con el prompt de producción de la app en tiempo real. El arreglo está en el prompt de esa app, no en mi runtime.

## Qué haría diferente

Construí la capa de delegación antes de medir el ahorro para el que existe. La medición de tokens debió correr en paralelo desde la primera semana. También habría dejado menos eslabones: dos de los tres terminaron alcanzables solo con un pin explícito.

Para el CLI de deliberación revisaría si los veredictos del árbitro superan a la decisión primaria. Creo que sí porque las auditorías se leen bien, y eso no es evidencia.

## Mi parte

Elegí la arquitectura, escribí las restricciones, fijé las reglas de enrutamiento y los criterios de kill, y decidí qué no construir. Corrí las mediciones y leí los diffs. Agentes de código escribieron parte del código bajo mis specs y restricciones; yo lo revisé y soy dueño de las decisiones que contiene. No lo escribí todo a mano.
