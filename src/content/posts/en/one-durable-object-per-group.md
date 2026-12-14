---
title: "One Durable Object per group for local-first sync"
seoTitle: "One Durable Object per group (local-first)"
description: "How Egala syncs shared expense groups: an append-only op log in one Durable Object per invite code, an outbox on the phone, and the trade-offs."
lang: en
translationKey: one-durable-object-per-group
pubDate: 2026-12-13
tags: [cloudflare, sync, local-first, sqlite]
caseStudy: en/egala
---

I gave each shared expense group in Egala its own Durable Object, named by the group's invite code, holding an append-only table of operations. Phones push their changes to it and pull everyone else's, and each phone rebuilds the group's balances by replaying the log, so the server never stores or computes the current state.

This post covers why I chose a log, how the object and the outbox work, and what I gave up.

## Why a log and not a table of current state

A group of friends adds expenses from several phones, some offline. If the server held the current state, it would have to decide what happens when two phones edit at once, and it would need an identity to attach each edit to. I did not want either. Egala groups have no accounts.

An append-only log removes both problems. The server only answers two questions: append these ops, and give me the ops after position N. It never interprets an expense. Conflicts are resolved the same way on every phone because every phone replays the same ordered log.

There are four kinds of op: `expense.add`, `expense.remove`, `settlement.add` and `settlement.remove`. Deleting an expense appends a remove op. The original add stays in the log. That costs storage and buys a simple rule: nothing is ever edited in place on the server.

## The object

The invite code is the object's name, so the Worker reaches a group with `getByName(code)` and no lookup table. D1 holds accounts, usage counts and feedback, and no expense. A group's data lives in one SQLite database that only that object can touch.

A simplified version of the object:

```ts
// Simplified. Not the production code.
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

Three details matter more than they look.

- `op_id` is unique and the insert ignores duplicates. A phone that retries a push after a dropped connection cannot create a second expense.
- `seq` is the table's rowid, so a skipped duplicate leaves no gap, and `since` is a plain integer cursor.
- Each method runs inside the object, so a push is one atomic step without any locking code on my side.

The `ops` table is created only when a group is created. Asking for a code that does not exist reads nothing and writes nothing, so probing random codes does not allocate storage.

## The phone: outbox first

On the phone, every local change to a shared group queues its op in an outbox table before the local write, and takes it back out if the write fails. If the app dies between the two steps, the op still reaches the server and returns on the next pull. A sync does two things in order: push the pending ops in chunks of 500, then pull pages after the last position it saw and replay them.

Replay is idempotent by entity id. A phone's own ops come back on the next pull and change nothing. An add whose remove is still waiting in the outbox is not revived.

```ts
// Simplified sync of one group.
async function syncGroup(group: Group) {
  const pending = await outbox.pending(group.id);
  for (const chunk of chunks(pending, 500)) {
    await api.push(group.code, chunk);
    await outbox.acknowledge(chunk);
  }
  let since = group.lastSeq;
  while (true) {
    const page = await api.pull(group.code, since);
    for (const entry of page.ops) apply(entry.op); // idempotent by entity id
    since = page.ops.at(-1)?.seq ?? since;
    if (!page.hasMore) break;
  }
  await groups.saveCursor(group.id, since);
}
```

Pending ops go out first, then the pull. There is no server push. A phone sees new ops when it opens the group, after its own change, or on pull to refresh.

## The invite code is the only key

The code has 10 characters from a 30-character alphabet with no look-alike characters (no 0 and O, no 1, I and L). Whoever has it can read the group and push to it. There is no member list the server checks a caller against.

The server still validates what it can without identity. It refuses an op that names a member outside the group. It refuses an expense whose shares do not add up to its amount or that repeats a member. It caps a push at 500 ops, a group at 30 members, and a request body at 1 MiB. A rate limit sits in front of the group routes.

I accepted this because the use case is friends and flatmates sharing a code in a chat. It is not the right design for strangers or for anything where someone must be removed.

## What the log does not give you

- **Membership is fixed at creation.** There is no op to add a member. A claim operation lets a phone take over an existing member, which covers a lost phone, but it does not cover a new person joining a trip halfway.
- **Plain JSON on the server.** The Worker does not interpret values, but anyone with access to the Cloudflare account can read the ops.
- **Replay cost grows with the log.** Pulls are paged at 1000 ops, and a group of friends does not produce a huge log, but I have not built compaction.

## What I would do differently

I would design membership changes into the log from the first version. Adding `member.add` later means a protocol bump, and every installed app has to keep working against a server that accepts both versions. I handle that for the wire contract already (a protocol constant and a server that accepts the previous version), but it is cheaper not to need it.

I would also add code rotation before opening groups to wider use. Today a leaked code cannot be revoked.

Finally, I would keep the in-memory sync server used in the tests closer to the real object's rules. It lets the phone's sync logic run without a network, but it is a second implementation of the same behavior, and two implementations drift.

The product, the other sync protocol (personal backup, a different problem with a per-record rule) and the rest of the stack are in the [Egala case study](/work/egala/).
