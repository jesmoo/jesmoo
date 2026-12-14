---
title: "Always-on agents between a deterministic gate and a deterministic effect"
seoTitle: "Always-on agents: gate and effect"
description: "About twenty scheduled agents run unattended: a script decides if there is work, a script does the irreversible step, and a Worker notices silence."
lang: en
translationKey: always-on-agents
kind: personal
context: "Personal automation"
role: "Designer, operator and reviewer"
period: "Dec 2026 to present"
stack: [Python, TOML, launchd, Hermes Agent, Cloudflare Workers, D1, TypeScript]
outcome: "About twenty scheduled agents run unattended; a script gates every model call and performs every irreversible step."
readouts:
  - { value: "88%", label: "scheduled agent runs that found no work, measured before gating", selfReported: true }
  - { value: "30 min", label: "of heartbeat silence before the off-machine Worker raises an alert", selfReported: false }
  - { value: "20", label: "scheduled bots in the repository", selfReported: false }
flow:
  caption: "Every bot has the same shape. The model sits in the middle and neither starts nor finishes the work."
  steps:
    - { label: "Gate", note: "A script prints a fingerprint of the work. Empty means skip." }
    - { label: "Agent", note: "Runs only when the fingerprint changed, in a role with its own model." }
    - { label: "Effect", note: "Merge, delete or create: a script that re-checks every guard." }
    - { label: "Heartbeat", note: "A Worker alerts when the machine is silent for more than 30 minutes." }
order: 7
---

## Context

This is a personal project, running since December 2026. It is a set of always-on agents built on the Hermes Agent runtime. They watch repositories and work queues, review and fix pull requests, merge the ones that pass every check, turn tickets into cards for other agents, and send one daily digest. It runs on a single machine at home. It is weeks old.

## The problem

I wanted agents working around the clock without three failure modes: cost I did not choose, an irreversible action taken on a bad guess, and a failure nobody sees. The first one showed up in the first week. I measured the scheduled runs and 88% of them ended with nothing to do. Those runs still used about 25 million of roughly 30.5 million daily tokens, because the model had to read the state and decide that nothing needed doing.

## Constraints

- One personal machine, scheduled with the system scheduler. If it sleeps or goes offline, nothing else notices.
- Model access comes from two vendor subscriptions with quotas, not from a metered API budget.
- No human is present when a job runs. Whatever it prints goes straight to a chat channel.
- Shared code has to run on two Python versions, because the system interpreter is old and the runtime ships a new one.
- Merging and deleting cannot be undone by apologizing.

## What I did

I gave every bot the same shape: gate, agent, deterministic effect.

**The gate** is a script. It prints a fingerprint of the work, for example the list of pull requests whose latest commit has no real review. Empty output means skip. The same fingerprint is not re-run for a day unless it changes. A gate that cannot reach the code host skips quietly instead of waking the model. A per-gate lock stops a webhook and the hourly timer from handling the same commit twice.

**The agent** runs only when the fingerprint is new. Roles (reviewer, builder, triage) are profiles with their own model, effort and fallback. When it needs a decision from me it writes a draft to a ledger instead of asking in the channel, and an answered question is not asked again.

**The effect** is a script whenever it can be. Merging is a plain program with a list of conditions: not a draft, no conflicts, green checks, a real review of the exact commit, no requested changes, no open threads, no secret findings. The agent cannot merge by itself, and a push guard on the agent clones only lets agent-prefixed branches through.

I considered two alternatives. A prompt that says "reply SILENT if nothing changed" is what I had, and it is what burned the tokens. A small model as the check still makes a non-deterministic call before every run. A script was cheaper and testable, so I picked it.

Around that sit a few pieces. A quota guard pauses model work only when both vendors are spent. A deploy script validates, runs the unit tests on both Python versions, syncs, then reconciles scheduled jobs; it is a dry run by default and backs up everything it overwrites. Every decision a bot makes has a test fixture.

The last piece is a small Cloudflare Worker with two jobs. It receives code-host webhooks, verifies the signature, keeps only the fields needed to pick a job (never titles, bodies or diffs), and the machine pulls them every two minutes so a job wakes at once instead of waiting for the hourly poll. It also holds the dead-man switch: a watchdog started by the system scheduler posts a heartbeat every ten minutes, and a Worker cron trigger alerts when the last beat is older than 30 minutes, and again when it returns. The watchdog is deliberately outside the agent runtime, and the alert is deliberately outside the machine.

## Result

- About twenty scheduled bots run without me. Each has a gate, and the ones that spend model tokens are marked so the quota guard can pause them.
- The gate answers the 88% problem by construction: a run with no work no longer starts a model. I have not re-measured the daily token total since, so I do not claim a saving number.
- Merging, deleting and card creation are scripts with tests.
- A silent machine produces an alert from somewhere else.

## What I would do differently

I would write the gate before the agent for every new bot, not after the first noisy week. I would make the Worker refuse to start without its alert destination: in its first version the dead-man switch could record a missing heartbeat but could not say so until I set that secret. And I would not parse the agent's "nothing to report" marker as text. The runtime swapped it for a notice on one path, and three of those notices reached the alert channel before I mapped them back. A structured exit status is the right contract.

## My part

I designed the pattern, chose what is a script and what is an agent, wrote the guard conditions and decided what the agents may never do. A coding agent wrote part of the code and the tests. I specify, constrain, review and verify, and I own the decisions about what runs unattended. I did not write the runtime itself.
