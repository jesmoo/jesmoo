---
title: "Si la consulta falla, se niega: opt-out de SMS que nunca queda contactable"
seoTitle: "Si la consulta falla, se niega: opt-out de SMS"
description: "Guarda el opt-out de SMS por número, aplica STOP a todos los registros que lo comparten y niega cuando la query falla. Más elegibilidad por canal."
lang: es
translationKey: fail-closed-sms-opt-out
pubDate: 2026-12-13
tags: [messaging, consent, backend, reliability]
caseStudy: es/consent-fails-closed
---

Indexa el opt-out de SMS por número de teléfono, no por el registro que recibió el STOP, y aplícalo a todos los registros que comparten ese número. Cuando la propia validación de consentimiento falla, aplica la regla de "si falla, se niega": una query fallida nunca debe significar "contactable".

Esto es práctica de ingeniería de un producto de mensajería en el que trabajé, no asesoría legal. Las reglas de consentimiento cambian según el país y el tipo de mensaje, así que pregunta a un abogado qué te aplica. Lo que sigue trata solo de cómo construir el sistema para que, sea cual sea la regla, el código no pueda romperla en silencio.

## Por qué el número es la llave correcta

Un CRM guarda registros de personas. Una persona puede tener más de un registro, y dos registros pueden llevar el mismo teléfono: un duplicado, o una línea que comparten dos personas.

Un registro es una mala unidad de consentimiento para SMS, porque el mismo número puede estar en varios. Por eso hago del número la unidad de consentimiento para SMS. Una lista de supresión guarda números. Cada envío, de campaña o uno a uno, consulta la lista antes de salir. START quita el número de la lista, así que el envío se reanuda solo cuando la persona lo pide.

```ts
// simplificado
async function canTextNumber(number: string): Promise<boolean> {
  const suppressed = await suppressionList.has(normalize(number));
  return !suppressed;
}
```

Normaliza el número igual al escribir y al leer. Una lista que guarda `+52 33 ...` y una query que busca `5233...` es una lista que nunca coincide.

## Propaga el STOP, dentro del límite de tiempo

Poner el número en la lista bloquea el envío. Normalmente quieres más: que los propios registros muestren que están dados de baja, para que la UI y los reportes coincidan con la lista.

Un STOP entrante llega por un webhook con un límite de tiempo. Si muchos registros comparten el número, actualizarlos todos en una sola invocación puede agotar el tiempo y quedar a medias. Por eso el trabajo corre en rebanadas acotadas.

```ts
// simplificado
async function applyStop(number: string, cursor?: string) {
  await suppressionList.add(normalize(number)); // idempotente
  const page = await records.findByNumber(number, { after: cursor, limit: SLICE });
  await records.markSmsOptedOut(page.items.map((r) => r.id));
  if (page.next) await continueLater(number, page.next);
}
```

Tres propiedades importan más que el tamaño exacto de la rebanada. Cada rebanada es idempotente, así que un reintento no hace daño. Cada rebanada cabe con holgura en el límite. Y el trabajo puede continuar desde un cursor, así que un fallo en la cuarta rebanada no borra la primera, la segunda ni la tercera.

## Si la query falla, se niega

La regla que da título al post es la más pequeña. Cuando se crea un registro nuevo, el código consulta la lista de supresión. Si esa query lanza error o expira, el alta falla.

La alternativa es crear el registro y marcar su consentimiento como "desconocido". Se ve más amable. También está a un branch olvidado de un `if (!optedOut)` que trata lo desconocido como válido. Un alta rechazada hace ruido. El ruido se nota y se corrige. Un valor por defecto silencioso, no.

```ts
// simplificado
async function createRecord(input: NewRecord) {
  const suppressed = await suppressionList.has(normalize(input.phone)); // puede lanzar error
  return records.insert({ ...input, smsOptedOut: suppressed });
}
```

No hay un `try/catch` que se trague el error y siga. Si la query lanza error, quien llama ve el error y reintenta. El costo de un falso "no" es un reintento. El costo de un falso "sí" es un mensaje a alguien que dijo que pararas.

## Una bandera no puede guardar dos respuestas

El consentimiento cambia por canal, así que una sola bandera de exclusión es demasiado gruesa. Si significa "no contactar a esta persona", no puede decir qué canal se rechazó.

Uso tres niveles. La exclusión general saca a la persona de todo. Después la elegibilidad se decide por canal, así que SMS y email tienen cada uno su respuesta. Quien rechaza SMS de marketing queda no elegible para SMS y sigue disponible por email.

```ts
// simplificado
type Eligibility = { excluded: boolean; sms: boolean; email: boolean };

const canSend = (e: Eligibility, channel: "sms" | "email") =>
  !e.excluded && e[channel];
```

## Haz el backfill de los opt-outs existentes sin riesgo

Los opt-outs existentes tenían que entrar al modelo. La migración corre en dry run por defecto, es aditiva y se puede repetir sin riesgo. Aditiva significa que solo agrega entradas de supresión y nunca quita una. Repetible significa que correrla dos veces deja el mismo estado. Dry run por defecto significa que la primera corrida solo reporta lo que haría, y una corrida real exige una bandera explícita de confirmación.

```bash
# simplificado: reporta lo que agregaría, no cambia nada
node backfill-optouts.js

# aplica el mismo plan
node backfill-optouts.js --confirm
```

Lee la salida del dry run antes de confirmar. Un backfill que solo puede agregar es la forma correcta aquí, porque el único error que no te puedes permitir es quitar una supresión.

## Qué haría diferente

Escribiría los casos de falla como lista de pruebas desde el principio: la query lanza error, número con muchos registros, START después de STOP, una rebanada que muere a la mitad, un número escrito en dos formatos.

También pondría una métrica al fan-out. Las rebanadas acotadas protegen al handler, y convierten "cuánto falta para que todos los registros estén actualizados" en una pregunta que necesita un número en un dashboard, no una suposición.

Las restricciones y el backfill están en el caso de estudio: [Consentimiento de mensajería que niega por defecto](/es/work/consent-fails-closed/).
