---
title: "Consentimiento de mensajería que falla cerrado"
description: "Opt-outs de SMS en una lista de supresión por teléfono: STOP alcanza todos los registros del número y una validación fallida nunca significa contactable."
lang: es
translationKey: consent-fails-closed
kind: work
context: "SaaS B2B de EE. UU."
role: "Ingeniero backend"
period: "2025"
stack: [TypeScript, Node.js, Webhooks, Data migrations]
outcome: "Los opt-outs se respetan por número de teléfono y los clientes conservan su alcance por email cuando alguien rechaza SMS."
readouts: []
flow:
  caption: "Ruta simplificada de un STOP entrante y de un registro nuevo creado sobre un número suprimido."
  steps:
    - { label: "STOP entrante", note: "El número entra primero a la lista de supresión" }
    - { label: "Fan-out en rebanadas", note: "Todos los registros del número, acotado por corrida" }
    - { label: "El alta revisa la lista", note: "Si la consulta falla, el alta falla" }
    - { label: "Elegibilidad por canal", note: "SMS y email se deciden por separado" }
order: 2
featured: true
---

## Contexto

El producto envía SMS y emails, de marketing y uno a uno, en nombre de los clientes. Cada mensaje llega a una persona que puede tener varios registros en el CRM, y algunos de esos registros comparten el mismo teléfono.

Un bug de consentimiento en un producto de mensajería es la queja de una persona real que nos pidió parar. Mi trabajo cubrió desde el modelo de datos hasta el backfill de los opt-outs históricos.

## El problema

Dos huecos: uno sobre números frente a registros y otro sobre una bandera que significaba demasiado.

Primero, un STOP se aplicaba al registro que lo recibía. Si otro registro compartía ese número, seguía siendo contactable, y una campaña posterior podía mandarle SMS a la misma persona que acababa de darse de baja.

Segundo, una sola bandera de exclusión cargaba demasiados significados. Rechazar SMS de marketing también sacaba a la persona del email, porque esa bandera no podía decir qué canal se había rechazado. Los clientes perdían alcance que sí les correspondía conservar.

## Restricciones

- Los webhooks entrantes corren con un límite de tiempo por handler. Un STOP que se propaga a muchos registros no puede hacer todo el trabajo en una sola invocación.
- Los backfills tocan datos de producción. Todo lo que corrí tenía que ser seguro de ejecutar dos veces y mostrar su efecto antes de cambiar algo.
- Una validación de consentimiento fallida nunca debe resolver a "contactable". El costo de un falso "sí" es una queja; el costo de un falso "no" es un reintento.
- Los clientes esperan que se respete el consentimiento de SMS sin perder su audiencia de email.

## Qué hice

**Supresión por número de teléfono.** El opt-out vive en una lista de supresión indexada por el número, no en un registro. Todo envío de SMS, de campaña o uno a uno, consulta la lista. START quita el número de nuevo, así que el envío de SMS se reanuda solo cuando la persona lo pide.

**Fan-out de STOP en rebanadas acotadas.** Hacer todo el fan-out dentro del handler del webhook no funciona: con muchos registros en un número se toparía con el límite de tiempo y dejaría el trabajo a medias. Las actualizaciones por registro corren en rebanadas acotadas que caben cada una dentro del límite del handler, así que el trabajo termina a lo largo de varias corridas en lugar de una sola.

**Una consulta fallida hace fallar el alta.** Al crear un registro nuevo, el código revisa la lista de supresión. Si esa consulta da error, el alta también. La alternativa es crear el registro y marcarlo como "desconocido", y no lo hice: un estado desconocido está a un bug de tratarse como contactable. Que el alta falle hace ruido, y el ruido es justo lo que se busca.

**Elegibilidad en tres niveles.** Sustituí la bandera única por un modelo que separa la exclusión general de una persona de la elegibilidad por canal. La exclusión general la saca de todo. La elegibilidad por canal dice si se puede usar SMS o email. Rechazar SMS de marketing ahora cambia la respuesta de SMS y deja el email intacto.

**Un backfill cuidadoso por defecto.** Los opt-outs históricos tenían que entrar al nuevo modelo. La migración corre en dry-run por defecto, es aditiva (solo agrega entradas de supresión, nunca quita) y se puede repetir sin riesgo. Correrla de verdad exige una bandera explícita de confirmación. El dry-run reporta lo que agregaría, para poder revisarlo antes de confirmar.

**Contactabilidad en la UI.** La interfaz muestra si una persona se puede contactar y por qué canal, para que el cliente no tenga que adivinar por qué un mensaje no salió.

## Resultado

El trabajo de consentimiento se entregó completo: la lista de supresión, el manejo de STOP y START, el fan-out, el modelo de tres niveles, el backfill y la UI. Ahora un opt-out se respeta en todos los registros del número, y los clientes conservan su alcance por email mientras se respeta el consentimiento de SMS.

No tengo números de quejas de antes y después, y no los voy a inventar. El resultado es un comportamiento que puedo enunciar y defender: una validación fallida detiene la acción en lugar de permitirla.

## Qué haría diferente

Escribiría la regla de "falla cerrado" como lista de pruebas antes de la primera línea de código, en vez de descubrir cada caso mientras construía. Los casos son baratos de enumerar: consulta que falla, número con muchos registros, START después de STOP, una rebanada que falla a la mitad.

También agregaría una alerta para cuando el fan-out se quede atrás. Las rebanadas acotadas protegen al handler, pero vuelven "cuánto tarda en actualizarse cada registro" una pregunta que necesita un número en un dashboard.

## Mi parte

Trabajé en el diseño, la implementación y el backfill, incluidas las reglas de falla. Esto es práctica de ingeniería, no asesoría legal; la lectura legal de las reglas de consentimiento le corresponde a un abogado.

Hay una explicación más larga de las reglas de falla en [Falla cerrado: un opt-out de SMS que nunca queda como contactable](/es/blog/fail-closed-sms-opt-out/).
