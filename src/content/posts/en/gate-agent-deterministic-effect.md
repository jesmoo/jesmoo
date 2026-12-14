---
title: "Gate, agent, deterministic effect"
description: "How I run scheduled agents without trusting them: a script decides if there is work, a script performs the irreversible step, and a Worker watches the machine."
lang: en
translationKey: gate-agent-deterministic-effect
pubDate: 2026-12-13
tags: [agents, automation, cloudflare, python, reliability]
caseStudy: en/always-on-agents
---

Put the model between two scripts. The first one, the gate, decides whether there is any work at all. The second one, the effect, performs anything that cannot be undone. The agent in the middle only reads, thinks and proposes.

I run about twenty scheduled agents this way on one personal machine. The pattern came from a measurement, not from taste: in the first week, 88% of my scheduled agent runs ended with nothing to do, and they still used about 25 million of roughly 30.5 million daily tokens. This post is the pattern and the one external piece it needs. The wider project is in the [case study](/work/always-on-agents/).

## The gate

A gate is a script that prints a fingerprint of the work. Empty output means there is nothing to do, and the agent never starts. Here is a simplified version for "pull requests that have no real review on their latest commit":

```python
import hashlib, json, time

def fingerprint(prs):
    pending = sorted(
        (p["number"], p["head_sha"])
        for p in prs
        if not p["draft"] and not p["reviewed_on_head"]
    )
    if not pending:
        return ""
    return hashlib.sha256(json.dumps(pending).encode()).hexdigest()

def should_run(fp, last):
    if not fp:
        return False                      # no work
    fresh = time.time() - last.get("at", 0) < 86400
    return not (fp == last.get("fp") and fresh)   # same work, already handled
```

Three details matter more than the code.

- An unchanged fingerprint is skipped, but only for a day. If the agent missed something, the next day it tries again.
- A gate that cannot reach its source (the code host is down) skips quietly. A failing gate must not wake the expensive part.
- One lock per gate. A webhook and the hourly timer can both fire for the same commit, and without a lock you get two reviews of one commit.

The gate is boring on purpose. It has no model, it is cheap, and I can write a test for every branch of it.

## The agent

The agent runs only when the fingerprint is new, and it receives that fingerprint as its starting point. It runs in a role: reviewer, builder or triage. Each role is a profile with its own model, effort level and fallback, so the choice of model is configuration, not code.

Two rules keep it contained. It never asks me a question in the channel. If it needs a decision it writes a draft to a ledger, and an answered question is never asked again. And it never performs the irreversible step itself.

## The effect

The effect is where the damage would happen, so it is the part I want to read in a diff. Merging a pull request is a plain program that re-checks every condition at the moment it acts:

```python
def can_merge(pr):
    return (
        not pr["draft"]
        and not pr["conflicts"]
        and pr["checks"] == "success"
        and pr["review_on_head"]            # a real review of this exact commit
        and not pr["changes_requested"]
        and pr["open_threads"] == 0
        and not pr["secret_findings"]
    )
```

The agent can make a pull request pass those conditions: fix the failing check, answer the thread, resolve the conflict. It cannot talk the effect into merging, because the effect does not read prose. There are also hard denials in the agent configuration (no force push, no push to the default branch) and a push guard on the agents' clones that only lets agent-prefixed branches through. Those are belts for the case where a prompt is ignored.

Deleting a branch and creating a card for another agent follow the same rule. Anything irreversible is a script with a test.

## Why not just prompt for it

I tried the obvious version first: a scheduled agent whose prompt says to answer a silent marker when nothing changed. It works, and it is expensive, because the model has to load the state and reason its way to "nothing". A small model as the check does not fix it. It is still a call before every run, and it can be wrong in a different way each time.

The gate wins on three counts: cost scales with real work, behavior is testable, and the failure mode is "did nothing" instead of "did something odd".

## The part that lives off the machine

Every guard above runs on the same machine as the agents. If that machine sleeps, nothing complains. So one small piece lives elsewhere: a Cloudflare Worker with a dead-man switch.

A watchdog started by the system scheduler (not by the agent runtime) posts a heartbeat every ten minutes. The Worker runs a cron trigger every fifteen minutes and compares the time of the last beat with now:

```ts
// Simplified cron handler
const STALE_MS = 30 * 60 * 1000;

export default {
  async scheduled(_evt: ScheduledEvent, env: Env) {
    const beat = Number(await getState(env, "beat") ?? 0);
    const alerted = await getState(env, "alerted");
    if (Date.now() - beat > STALE_MS && !alerted) {
      await setState(env, "alerted", String(Date.now()));
      await notify(env, "No heartbeat for more than 30 minutes");
    }
  },
};
```

The beat endpoint clears the flag and sends one more message when the machine returns. Thirty minutes is three missed beats, so a single late beat does not alert. The point of the placement is that the thing watching the machine does not depend on the machine.

The same Worker also relays code-host webhooks. It verifies the signature, stores only the fields needed to choose a job (never titles, bodies or diffs), and the machine pulls them every two minutes to wake the right job at once. If the Worker is down, the hourly poll still works.

## What I would do differently

I would write the gate first for every new bot. My first version of the pattern was a prompt, and the gate only arrived after I measured the waste.

I would make the Worker refuse to start without its alert destination. In my first version the dead-man switch recorded a missing heartbeat but could not tell me until I set a secret, which means it looked finished and was not.

And I would not use text as a contract between the agent and the scheduler. The runtime replaced my "nothing to report" marker with a notice on one code path, and three of those notices reached the alert channel before I mapped them back. A structured exit status would have avoided it.

I also have not re-measured the token total after adding the gates, so I do not have a saving number to give you. Only the 88%, which is why the gates exist.

More on the whole system, and what I own versus what a coding agent wrote, is in the [case study](/work/always-on-agents/).
