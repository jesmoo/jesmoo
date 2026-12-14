---
title: "Un Durable Object por grupo para sincronización local-first"
seoTitle: "Un Durable Object por grupo (local-first)"
description: "Cómo sincroniza Egala los grupos de gastos: un log de ops de solo anexar en un Durable Object por código, un outbox en el teléfono y sus costos."
lang: es
translationKey: one-durable-object-per-group
pubDate: 2026-12-13
tags: [cloudflare, sync, local-first, sqlite]
caseStudy: es/egala
---

A cada grupo compartido de gastos en Egala le di su propio Durable Object, nombrado con el código de invitación del grupo, que guarda una tabla de operaciones de solo anexar. Los teléfonos le envían sus cambios y traen los de los demás, y cada teléfono reconstruye los saldos del grupo reproduciendo el log, así que el servidor nunca guarda ni calcula el estado actual.

Este texto explica por qué elegí un log, cómo funcionan el objeto y el outbox, y a qué renuncié.

## Por qué un log y no una tabla de estado actual

Un grupo de amigos agrega gastos desde varios teléfonos, algunos sin conexión. Si el servidor guardara el estado actual, tendría que decidir qué pasa cuando dos teléfonos editan a la vez, y necesitaría una identidad para atribuir cada edición. No quería ninguna de las dos cosas. Los grupos de Egala no tienen cuentas.

Un log de solo anexar elimina ambos problemas. El servidor solo responde dos preguntas: anexa estas ops y dame las ops después de la posición N. Nunca interpreta un gasto. Los conflictos se resuelven igual en todos los teléfonos porque todos reproducen el mismo log ordenado.

Hay cuatro tipos de op: `expense.add`, `expense.remove`, `settlement.add` y `settlement.remove`. Borrar un gasto anexa una op de remove. El add original se queda en el log. Eso cuesta almacenamiento y compra una regla simple: en el servidor nada se edita en su lugar.

## El objeto

El código de invitación es el nombre del objeto, así que el Worker llega a un grupo con `getByName(code)` y sin tabla de búsqueda. D1 guarda cuentas, conteos de uso y comentarios, y ningún gasto. Los datos de un grupo viven en una base SQLite que solo ese objeto puede tocar.

Una versión simplificada del objeto:

```ts
// Simplificado. No es el código de producción.
export class GroupObject extends DurableObject {
  append(deviceId: string, ops: Op[]): number {
    return this.ctx.storage.transactionSync(() => {
      for (const op of ops) {
        this.ctx.storage.sql.exec(
          "INSERT INTO ops (op_id, device_id, body) VALUES (?, ?, ?) ON CONFLICT (op_id) DO NOTHING",
          op.opId, deviceId, JSON.stringify(op),
        );
      }
      return this.head();
    });
  }

  pull(since: number, limit: number) {
    return this.ctx.storage.sql
      .exec("SELECT seq, body FROM ops WHERE seq > ? ORDER BY seq LIMIT ?", since, limit + 1)
      .toArray();
  }
}
```

Tres detalles importan más de lo que parece.

- `op_id` es único y el insert ignora duplicados. Un teléfono que reintenta un push tras perder la conexión no puede crear un segundo gasto.
- `seq` es el rowid de la tabla, así que un duplicado omitido no deja huecos y `since` es un cursor entero simple.
- Cada método corre dentro del objeto, así que un push es un solo paso atómico sin código de bloqueo de mi parte.

La tabla `ops` se crea solo cuando se crea un grupo. Pedir un código que no existe no lee ni escribe nada, así que probar códigos al azar no reserva almacenamiento.

## El teléfono: outbox primero

En el teléfono, cada cambio local a un grupo compartido pone su op en una tabla outbox antes de escribir localmente, y la saca si la escritura falla. Si la app muere entre los dos pasos, la op igual llega al servidor y regresa en el siguiente pull. Una sincronización hace dos cosas en orden: envía las ops pendientes en bloques de 500 y luego trae páginas posteriores a la última posición que vio y las reproduce.

La reproducción es idempotente por id de entidad. Las ops propias regresan en el siguiente pull y no cambian nada. Un add cuyo remove sigue esperando en el outbox no se revive.

```ts
// Simplificado: sincronización de un grupo.
async function syncGroup(group: Group) {
  const pending = await outbox.pending(group.id);
  for (const chunk of chunks(pending, 500)) {
    await api.push(group.code, chunk);
    await outbox.acknowledge(chunk);
  }
  let since = group.lastSeq;
  while (true) {
    const page = await api.pull(group.code, since);
    for (const entry of page.ops) apply(entry.op); // idempotente por id de entidad
    since = page.ops.at(-1)?.seq ?? since;
    if (!page.hasMore) break;
  }
  await groups.saveCursor(group.id, since);
}
```

Primero salen las ops pendientes y luego el pull. No hay push del servidor. Un teléfono ve las ops nuevas al abrir el grupo, después de un cambio propio o al deslizar para refrescar.

## El código de invitación es la única llave

El código tiene 10 caracteres de un alfabeto de 30 sin caracteres que se confundan (sin 0 y O, sin 1, I y L). Quien lo tiene puede leer el grupo y enviarle ops. No hay una lista de miembros contra la que el servidor valide a quien llama.

Aun así, el servidor valida lo que puede sin identidad. Rechaza una op que nombra a un miembro fuera del grupo. Rechaza un gasto cuyas partes no suman su monto o que repite un miembro. Limita un push a 500 ops, un grupo a 30 miembros y el cuerpo de una petición a 1 MiB. Un límite de peticiones protege las rutas de grupos.

Acepté esto porque el caso de uso es amigos y roomies que se pasan un código por chat. No es el diseño correcto para desconocidos ni para nada donde haya que sacar a alguien.

## Lo que el log no te da

- **Los miembros quedan fijos al crear el grupo.** No hay una op para agregar un miembro. Una operación de claim permite que un teléfono tome el lugar de un miembro existente, lo que cubre un teléfono perdido, pero no a una persona nueva que se une a mitad del viaje.
- **JSON plano en el servidor.** El Worker no interpreta los valores, pero cualquiera con acceso a la cuenta de Cloudflare puede leer las ops.
- **El costo de reproducir crece con el log.** Los pulls van paginados de 1000 ops y un grupo de amigos no produce un log enorme, pero no construí compactación.

## Qué haría distinto

Metería los cambios de miembros al log desde la primera versión. Agregar `member.add` después implica subir la versión del protocolo, y cada app instalada tiene que seguir funcionando contra un servidor que acepta ambas. Eso ya lo manejo para el contrato (una constante de protocolo y un servidor que acepta la versión anterior), pero es más barato no necesitarlo.

También agregaría rotación de códigos antes de abrir los grupos a más gente. Hoy un código filtrado no se puede revocar.

Por último, mantendría el servidor de sincronización en memoria que usan los tests más cerca de las reglas del objeto real. Permite correr la lógica de sincronización del teléfono sin red, pero es una segunda implementación del mismo comportamiento, y dos implementaciones se desfasan.

El producto, el otro protocolo de sincronización (el respaldo personal, otro problema con una regla por registro) y el resto del stack están en el [caso de estudio de Egala](/es/work/egala/).
