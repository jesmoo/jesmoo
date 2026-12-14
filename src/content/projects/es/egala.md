---
title: "Egala: app de gastos local-first con grupos compartidos"
seoTitle: "Egala: app de gastos local-first con grupos"
description: "App de gastos en español donde cada grupo se sincroniza con un Durable Object, sin cuentas, con su sitio y su ficha de tienda versionados en el repo."
lang: es
translationKey: egala
kind: personal
context: "Producto personal"
role: "Fundador, producto e ingeniería"
period: "2026 (en curso)"
stack: [TypeScript, Expo, React Native, SQLite, Cloudflare Workers, D1, Durable Objects, Astro, Vitest]
outcome: "Registro personal sin conexión y grupos compartidos con código de invitación, con el sitio y la ficha de tienda en el mismo repo."
readouts:
  - { value: "1 DO por grupo", label: "el código de invitación es el nombre del objeto; no hay cuentas", selfReported: false }
  - { value: "71 archivos test", label: "53 en la app y 18 en el Worker, contados en el repo", selfReported: false }
  - { value: "168 commits", label: "del 2 al 13 de diciembre de 2026, contados del historial de git", selfReported: false }
flow:
  caption: "Cómo viaja un cambio en un grupo compartido. El servidor guarda el log, nunca el estado actual."
  steps:
    - { label: "Escribir en el teléfono", note: "El cambio se guarda primero en SQLite local, así la app funciona sin conexión." }
    - { label: "Outbox", note: "La op entra a la cola antes de escribir y sale si la escritura falla." }
    - { label: "Push", note: "Las ops pendientes van al Durable Object del grupo en bloques de 500." }
    - { label: "Log de solo anexar", note: "Una tabla SQLite de ops por código; un id de op repetido se ignora." }
    - { label: "Pull", note: "Cada otro teléfono pide las ops posteriores a la última que vio." }
    - { label: "Replay", note: "Cada teléfono aplica las ops por id de entidad, así que repetir no cambia nada." }
liveUrl: https://egala.app
order: 5
featured: true
---

## Contexto

Egala es una app de gastos en español (es-MX) que construyo como producto propio. Registra gastos personales por mes, maneja cuentas, define presupuestos por categoría (con una vista 50/30/20), ejecuta cargos agendados y divide gastos en grupos mostrando quién le debe a quién. El sitio público está en https://egala.app. No afirmo nada sobre tiendas, descargas ni ingresos.

El primer commit es del 2 de diciembre de 2026.

## El problema

Las apps tipo Splitwise piden una cuenta y conexión. Yo quería presupuesto y cargos agendados ahí mismo para quien divide un viaje o un departamento en México, y que funcionara sin conexión. Pedirle a tres amigos una cuenta antes del primer gasto es perder al grupo.

## Restricciones

- Todo vive en SQLite en el teléfono y funciona sin conexión. No hay cuenta para empezar.
- Un grupo debe poder compartirse con gente que aún no instala nada: la identidad no puede depender de un inicio de sesión.
- Nada se cuenta, sincroniza ni respalda hasta que la persona acepta el aviso de privacidad en el primer arranque.
- Lo opero yo solo, así que el backend es pequeño: un Worker y ningún servidor.
- La app y el Worker son runtimes distintos que deben coincidir en el formato de los mensajes.

## Qué hice

**Dos protocolos de sincronización, porque son dos problemas.** El respaldo personal es una persona en varios teléfonos, así que usa una regla por registro: gana la última escritura, los borrados se guardan como tombstones y un reloj adelantado más de cinco minutos se reemplaza por la hora del servidor. Un grupo compartido son varias personas escribiendo a la vez, y ahí no quise que el servidor guardara el estado actual ni eligiera ganadores. Elegí un log de solo anexar de ops (`expense.add`, `expense.remove`, `settlement.add`, `settlement.remove`). El servidor las guarda en orden y cada teléfono las reproduce.

**Un Durable Object por grupo.** El código de invitación es el nombre del objeto, así que el Worker encuentra el grupo sin tabla de búsqueda y D1 nunca guarda un gasto. Cada objeto tiene su propio SQLite con una tabla `ops` donde el id de la op es único, así que reintentar un push no hace daño.

**Outbox primero en el teléfono.** Un cambio local pone su op en la cola antes de escribir y la saca si la escritura falla. Si la app se cae a la mitad, la op igual llega y regresa en el siguiente pull. Una sincronización envía las ops pendientes, luego hace pull y reproduce por id de entidad, así que las ops propias que regresan no cambian nada.

**Códigos de invitación en lugar de cuentas.** Diez caracteres de un alfabeto de 30 sin caracteres parecidos. El código es la única llave: quien lo tiene puede leer y editar el grupo. Acepté eso para amigos y roomies y limité las peticiones a las rutas de grupos. El servidor rechaza una op que nombra a alguien fuera del grupo y un gasto cuyas partes no suman.

**Un contrato, dos runtimes.** El contrato es un archivo TypeScript simple sin imports y el Worker lo importa por ruta relativa. Cambiar una forma es un cambio de protocolo: subo la constante de versión y el servidor sigue aceptando la anterior hasta que las apps instaladas se actualicen.

**Puertos y adaptadores en ambos lados.** El dominio y la aplicación son TypeScript plano y una regla de ESLint prohíbe ahí imports de React y Expo: el linter hace cumplir la arquitectura, no mi memoria.

**Sitio y ficha en el mismo repo.** El sitio en Astro tiene calculadoras y guías gratis e importa el mismo código de división que la app, así que no se contradicen. Los textos de la tienda son archivos con un script que falla si un campo se pasa de su límite.

## Resultado

- Una app funcional: gastos e ingresos, flujo del mes, presupuestos, cargos agendados, respaldo opcional y grupos compartidos por código.
- Un sitio público con calculadoras y guías en https://egala.app.
- 53 archivos de test en la app y 18 en el Worker, más typecheck y lint, antes de dar algo por terminado.

No tengo cifras de uso que publicar.

## Qué haría distinto

- **Los miembros quedan fijos al crear el grupo.** No hay una op para agregar a alguien. Metería los cambios de miembros al log desde el día uno.
- **Un código no se puede revocar.** Sirve para amigos, no para más. Primero, rotación.
- **Los registros son JSON plano en el servidor.** El Worker nunca los interpreta, pero cualquiera con acceso a la cuenta de Cloudflare puede leerlos. Si la app crece, cifraría en el teléfono.
- **Las divisiones son solo equitativas y no hay push del servidor.** Los cambios se ven al abrir el grupo o refrescar.
- **Faltan las capturas de Android.** Tienen que salir de una build real de Android, no de capturas de iOS.

## Mi parte

Soy dueño del producto, la arquitectura, la sincronización, el Worker, la app, el sitio y la ficha de tienda. Un agente de código escribió parte del código. Yo especifico el trabajo, fijo las restricciones (el repo tiene archivos de instrucciones y reglas de lint que el agente respeta), reviso los diffs, corro las verificaciones y respondo por lo que se publica. El código es privado por ahora; con gusto lo recorro en una llamada.
