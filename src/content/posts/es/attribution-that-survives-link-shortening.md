---
title: "Atribución que sobrevive al acortador de links"
description: "La atribución de campañas se rompe en tres lugares: links acortados, contactos que regresan y campañas previas al tracking. Cómo manejé cada uno."
lang: es
translationKey: attribution-that-survives-link-shortening
pubDate: 2026-12-13
tags: [attribution, sms, backfill, data-modeling]
caseStudy: es/campaign-attribution
---

La atribución falla en tres lugares predecibles: el link se acorta y pierde el id de campaña, un contacto que regresa queda fuera del conteo, y la campaña se envió antes de que existiera el tracking. Arregla cada uno por separado y deja intactos los totales que los clientes ya usan.

Trabajé los tres en un producto de mensajería que envía campañas de email y SMS para sus clientes. El caso de estudio tiene la versión corta: [Atribución de campañas que sobrevive al acortador de links SMS](/es/work/campaign-attribution/). Este post es el cómo.

## Falla 1: el link acortado

Un link de campaña lleva su identidad como parámetro:

```txt
https://example.com/form?campaign=c_123&channel=sms
```

Los SMS son cortos, así que el link pasa por un acortador. El mensaje termina con algo como `https://sho.rt/Ab3x`. Que `campaign=c_123` sobreviva depende de cómo el acortador guarda y redirige la URL original, y eso no lo controlas.

Hay dos maneras de manejarlo.

**Confiar en el parámetro.** Mandas la URL completa, dejas que el acortador redirija y lees el parámetro al llegar. En una demo funciona. Falla la primera vez que una redirección descarta o reescribe el query string, y la falla es silenciosa: la conversión ocurre, nadie registra a qué campaña pertenece y el reporte muestra un número menor al real.

**Cargar el id por tu cuenta.** Haces que la identidad sea parte de lo que controlas, para que el lado de aterrizaje pueda recuperar la campaña sin depender de que la redirección conserve algo. En cualquier caso, el identificador de campaña tiene que salir intacto del otro lado del link de SMS acortado.

Sea cual sea tu elección, pruébala contra el servicio real. Una versión simplificada de la prueba:

```ts
// Simplificado: manda un link con tracking por el acortador real,
// síguelo y verifica que el id de campaña llegue.
it("keeps the campaign id through the shortener", async () => {
  const short = await shortener.create(trackedUrl("c_123"));
  const landed = await followRedirects(short);
  expect(readCampaignId(landed)).toBe("c_123");
});
```

Esta es la prueba que hay que escribir primero.

## Falla 2: el contacto que regresa

Una campaña para reactivar contactos existentes trae un problema de fábrica. Las personas a las que llega ya están en el sistema, y una regla común dice que los registros que ya existen no cuentan como nuevos. Si tu funnel aplica esa regla, una campaña que hizo regresar a alguien no recibe crédito.

El arreglo tentador es quitar la regla. No lo hagas. Las pantallas existentes cuentan solo registros visibles, y los clientes comparan esos totales entre pantallas. Si cambias la definición, se mueven todos los números en los que confían.

Lo mejor es separar dos preguntas:

- Los totales del funnel responden "¿cuántos registros visibles hay en cada etapa?". Siguen contando solo lo visible.
- Los desgloses por campaña responden "¿por qué campaña llegó esta persona?". Acreditan a los contactos que regresan y que el funnel oculta.

El snapshot nocturno hace el crédito, de modo que el desglose lee un crédito guardado en lugar de recalcularlo en cada request. El costo es una diferencia que tienes que explicar: una campaña puede mostrar una conversión que el funnel no cuenta. Creo que es el trade-off correcto, porque los dos números responden preguntas distintas. Sigue siendo un costo, y el producto debería explicarlo donde aparecen los números.

Un esbozo de la forma:

```ts
// Simplificado: dos lectores sobre los mismos eventos, reglas distintas.
const funnelTotal = events.filter(e => e.visible).length;

const byCampaign = groupBy(
  events, // incluye los registros que el funnel oculta
  e => e.campaignId,
);
```

## Falla 3: campañas previas al tracking

Las campañas viejas no tienen atribución porque nada la registró. No las puedes reenviar. Solo puedes mirar los datos que ya existen y acreditar a los contactos anteriores a las campañas por las que probablemente llegaron.

Eso es un backfill, y un backfill toca datos de producción, así que lo sujeto siempre a las mismas reglas:

- Dry-run por defecto. La corrida real necesita una bandera de confirmación explícita.
- Aditivo. Escribe crédito nuevo y nunca reescribe registros existentes.
- Seguro de repetir. Correrlo dos veces deja el mismo estado que correrlo una.

```bash
# Uso simplificado
node backfill-attribution.js            # dry run: imprime lo que acreditaría
node backfill-attribution.js --confirm  # aplica los cambios
```

El dry run es lo que la gente se salta. También es lo que permite que alguien revise una muestra de los créditos propuestos antes de que algo cambie. Si los créditos propuestos se ven mal, corriges el matching y repites el dry run, sin nada que deshacer.

## La advertencia que atrapa el resto

Nada de esto sirve si una campaña sale con un link sin parámetros de tracking. La campaña se envía, llegan las conversiones y la atribución está vacía. Agregué una advertencia para ese caso, para que el hueco se vea mientras todavía se puede corregir. Una verificación al momento del envío cuesta poco. El mismo hueco descubierto una semana después, en un reporte, es una campaña perdida.

## Qué haría diferente

Escribir la prueba del acortador antes que cualquier parte del arreglo. El identificador es la única pieza que depende de un sistema que no controlo, así que necesita una verificación automática contra el servicio real. También pondría la explicación de totales del funnel contra desgloses por campaña dentro del producto, junto a los números, para que nadie la aprenda en un hilo de soporte.

Tampoco medí el comportamiento de los clientes antes y después, así que no afirmo nada al respecto. Lo que sí puedo decir es más acotado: los clientes ahora ven qué campaña produjo una conversión, en la lista y en el export, y los totales que ya usaban no se movieron.

Sobre el proceso: yo especifiqué las restricciones, revisé y verifiqué el trabajo, y un agente de código escribió parte del código. Las decisiones sobre qué acreditar, qué dejar intacto y cómo correr el backfill fueron mías y respondo por ellas.

Para el recuento completo, consulta el [caso de estudio](/es/work/campaign-attribution/).
