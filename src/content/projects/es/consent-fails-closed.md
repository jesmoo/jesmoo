---
title: "Consentimiento de mensajería que niega por defecto"
seoTitle: "Consentimiento de mensajería: niega por defecto"
description: "Opt-outs de SMS con lista de supresión por teléfono, manejo de STOP y START y elegibilidad por canal. Si la validación falla, se niega."
lang: es
translationKey: consent-fails-closed
kind: work
context: "SaaS B2B de EE. UU."
role: "Ingeniero backend"
period: "2025"
stack: [TypeScript, Node.js, Webhooks, Data migrations]
outcome: "Los opt-outs se respetan por número de teléfono y la elegibilidad se decide por separado para SMS y email."
readouts: []
flow:
  caption: "Ruta simplificada de un STOP entrante y de un registro nuevo creado sobre un número suprimido."
  steps:
    - { label: "STOP entrante", note: "El número entra primero a la lista de supresión" }
    - { label: "Fan-out en rebanadas", note: "Todos los registros del número, acotado por corrida" }
    - { label: "El alta revisa la lista", note: "Si la query falla, se rechaza el alta" }
    - { label: "Elegibilidad por canal", note: "SMS y email se deciden por separado" }
order: 2
featured: true
---

## Contexto

El producto envía SMS y emails, de marketing y uno a uno, en nombre de los clientes. Cada mensaje llega a una persona que puede tener varios registros en el CRM, y algunos de esos registros comparten el mismo teléfono.

Un producto de mensajería necesita opt-outs que se respeten por número de teléfono, no por registro, y elegibilidad decidida por canal. Diseñé ese modelo, desde el modelo de datos hasta el backfill de los opt-outs existentes.

## Objetivos de diseño

- El opt-out pertenece al número de teléfono, así que aplica a todos los registros que lo comparten.
- El consentimiento se decide por canal: rechazar SMS no debe cambiar lo que se permite por email.
- Una validación de consentimiento que no puede responder debe negar, nunca permitir.
- Todo lo que toque datos existentes debe poder ejecutarse dos veces sin riesgo y mostrar su efecto antes de cambiar algo.

## Restricciones

- Los webhooks entrantes corren con un límite de tiempo por handler. Un STOP que se propaga a muchos registros no puede hacer todo el trabajo en una sola invocación.
- El costo de un falso "sí" es un mensaje a alguien que pidió parar; el costo de un falso "no" es un reintento.

## Qué hice

**Supresión por número de teléfono.** El opt-out vive en una lista de supresión indexada por el número, no en un registro. Todo envío de SMS, de campaña o uno a uno, consulta la lista. STOP agrega el número y START lo quita, así que el envío de SMS se reanuda solo cuando la persona lo pide.

**Fan-out de STOP en rebanadas acotadas.** Hacer todo el fan-out dentro del handler del webhook no funciona: con muchos registros en un número se toparía con el límite de tiempo y dejaría el trabajo a medias. Las actualizaciones por registro corren en rebanadas acotadas que caben cada una dentro del límite del handler, así que el trabajo termina a lo largo de varias corridas en lugar de una sola.

**Si la query falla, se rechaza el alta.** Al crear un registro nuevo, el código revisa la lista de supresión. Si esa query da error, el alta también. La alternativa es crear el registro y marcarlo como "desconocido", y no lo hice: un estado desconocido está a un bug de tratarse como contactable. Rechazar el alta hace ruido, y el ruido es justo lo que se busca.

**Elegibilidad en tres niveles.** El modelo separa la exclusión general de una persona de la elegibilidad por canal. La exclusión general la saca de todo. La elegibilidad por canal dice si se puede usar SMS o email. Rechazar SMS de marketing cambia la respuesta de SMS y deja el email intacto.

**Un backfill con dry run por defecto.** Los opt-outs existentes tenían que entrar al modelo. La migración corre en dry run por defecto, es aditiva (solo agrega entradas de supresión, nunca quita) y se puede repetir sin riesgo. Correrla de verdad exige una bandera explícita de confirmación. El dry run reporta lo que agregaría, para poder revisarlo antes de confirmar.

**Contactabilidad en la UI.** La interfaz muestra si una persona se puede contactar y por qué canal, para que el cliente no tenga que adivinar por qué un mensaje no salió.

## Resultado

El trabajo de consentimiento se entregó completo: la lista de supresión, el manejo de STOP y START, el fan-out, el modelo de tres niveles, el backfill y la UI. Un opt-out se respeta en todos los registros del número, y la elegibilidad de SMS y email se decide por separado. El comportamiento que puedo enunciar y defender es que una validación fallida detiene la acción en lugar de permitirla.

## Qué haría diferente

Escribiría la regla de "si falla, se niega" como lista de pruebas antes de la primera línea de código, en vez de descubrir cada caso mientras construía. Los casos son baratos de enumerar: query que falla, número con muchos registros, START después de STOP, una rebanada que falla a la mitad.

También agregaría una alerta para cuando el fan-out se quede atrás. Las rebanadas acotadas protegen al handler, pero vuelven "cuánto tarda en actualizarse cada registro" una pregunta que necesita un número en un dashboard.

## Mi parte

Trabajé en el diseño, la implementación y el backfill, incluidas las reglas de falla. Esto es práctica de ingeniería, no asesoría legal; la lectura legal de las reglas de consentimiento le corresponde a un abogado.

Hay una explicación más larga de las reglas de falla en [Si la consulta falla, se niega: opt-out de SMS que nunca queda contactable](/es/blog/fail-closed-sms-opt-out/).
