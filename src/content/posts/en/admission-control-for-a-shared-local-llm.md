---
title: "Admission control for a shared local LLM"
description: "How I keep batch jobs from starving a real-time app that shares one local model server: a heartbeat status file, a refusal code and a mid-run abort."
lang: en
translationKey: admission-control-for-a-shared-local-llm
pubDate: 2026-12-13
tags: [llm, mcp, performance, architecture]
caseStudy: en/agent-tooling
---

When two clients share one local model server and one of them is real-time, the batch client has to refuse to run while the real-time one is active. Tuning the server does not fix it: I measured it, and the real-time request still missed its budget at every setting I tried. What worked was a small status file the real-time app writes, and a gate in the batch path that reads it before and during every generation.

This is the design, the numbers that forced it, and what still went wrong.

## The setup

One `llama-server` (llama.cpp, Metal) runs a 30B mixture-of-experts model, about 3B parameters active, quantized to 17.7 GB, on a Mac with 36 GB. It has two slots. Three kinds of client use it:

- A real-time app that needs the first sentence of an answer in about half a second.
- A delegation tool that sends code-writing units to a chain of providers, the last of which is this local model.
- A web UI I open by hand.

The server has no request priority. It schedules at batch level, so a second client that is prefilling a long prompt holds up everyone else until the prefill ends.

## What I measured

All of these are from my machine, on the real-time app's production prompt, before any design was fixed.

| Situation | Result |
|---|---|
| Warm request, alone | first sentence p50 506 ms, p95 532 ms |
| Second client only decoding | first-sentence p95 649-735 ms |
| Concurrent 8.2K prefill, batch 2048 | time to first token p50 4.4 s, p95 6.8 s |
| Concurrent 8.2K prefill, batch 512 | time to first token p50 1.6 s, p95 1.7 s |
| 32K prefill on its own | about 100 s |

Lowering the batch size from 2048 to 512 cost about 6% of prefill throughput and helped a lot. It still left the real-time request at 1.6 s. The only value that let a first sentence land during a prefill was a batch around 32, which gives up most of the prefill throughput. Even with no prefill at all, a second client that was just generating tokens broke the 600 ms budget.

So the options were:

1. Tune the batch size. Rejected: it improves the case without fixing it.
2. Run a second server for batch work. Rejected: two 17.7 GB copies do not fit in 36 GB next to everything else.
3. Add priorities to the server. Not available: the server has none, and I wanted to keep the runtime pinned and measured.
4. Refuse batch work on the shared model while the real-time app is capturing. Chosen.

I kept the batch size at 512 anyway. It is cheap, and it limits the damage when admission fails.

## The contract

The real-time app writes a status file on every state change, and every 30 s while it is active. The file is three fields:

```json
{ "captureActive": true, "since": "2026-12-13T10:00:00Z", "heartbeat": "2026-12-13T10:00:30Z" }
```

The reader is deliberately lenient in one direction. A missing file, an unparsable file, a stale heartbeat or `captureActive: false` all mean "admit". A fresh active file means "refuse". Staleness is 90 s, which is three missed heartbeats: one miss can be a busy event loop, three is a dead process. A heartbeat from the future counts as fresh.

Simplified, the decision is this:

```ts
type Status = { captureActive: boolean; heartbeat: string } | null;

function admit(status: Status, now: number) {
  if (!status || !status.captureActive) return { ok: true };
  const age = now - Date.parse(status.heartbeat);
  if (age > 90_000) return { ok: true }; // stale: treat as dead
  return { ok: false, code: "busy", retryAfterSec: 300 };
}
```

The refusal is a stable code with a retry hint, not an error string. The calling session escalates on codes. `retryAfterSec` is only a hint: the next call re-reads the file and decides again, so nothing caches an old answer.

I added no fields beyond these three: each one needs a reader.

## Where the gate sits

The gate is in the local provider only. The cloud providers in the chain never touch the GPU, so they are not gated, and a refusal from the local rung simply moves the unit to the next rung.

The gate runs first in the pipeline: admission, then input validation, then "is the runtime ready", then a context check, then the use case. An invalid request should not wait on a server health check, and a refused one should not wake a sleeping model.

It also runs during the work. A generation re-reads the status file every 2 s and aborts if the real-time app starts capturing. That came out of an audit, not a plan: I had reasoned about "before the call" and a capture that starts mid-generation would have shared the GPU for the rest of it.

## What went wrong

**The first criterion failed by 6 ms.** I set the warm-request target at 500 ms. With the real-time app's production prompt the p50 was 506 ms. It passes (377-401 ms) only if that app moves a JSON instruction into the cached system block. That is a change in the other app, and I recorded it as owed rather than quietly adjusting the target.

**A sleeping model crashed the server.** I let the model sleep after 30 idle minutes to give the memory back. Counting tokens on a sleeping server segfaulted that build, so the first call after idle killed it. The fix was to wake it with a one-token completion before anything else touches it.

**The process goes on demand too.** The model sleeps, but I also wanted the process gone when nobody uses it. A supervisor now stops the server once it reports sleeping and the status file shows no active capture. The cost is a cold start when the real-time app begins: the 30B model loads in 5-15 s from the page cache, and that app waits up to 120 s for the server instead of failing.

## What I would do differently

I would have written the status contract before the first benchmark, not after the second. I tuned flags that the gate made less important than I thought.

I would also test the gate against a real active session earlier. The refusal and the abort are covered by unit tests with a hand-written status file. The last step of the plan, watching memory and latency through one real session, was still unrecorded at my last check in September, so the design is proven in tests and in probes, not yet in a recorded real use.

A status file is a weak contract: no schema version, no ownership check. It is enough for one writer and one reader on one machine.

The wider system this belongs to, including the provider chain and the rules about who may call what, is in the case study [Agent tooling](/work/agent-tooling/).
