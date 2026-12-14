---
title: "Egala: a local-first expense app with shared groups"
seoTitle: "Egala: local-first expense app with groups"
description: "A Spanish-first expense app where groups sync through one Durable Object each, with no accounts, plus its own site and store listing kept in the repo."
lang: en
translationKey: egala
kind: personal
context: "Personal product"
role: "Founder, product and engineering"
period: "2026 (ongoing)"
stack: [TypeScript, Expo, React Native, SQLite, Cloudflare Workers, D1, Durable Objects, Astro, Vitest]
outcome: "Offline personal ledger plus shared groups synced by invite code, with the site and store listing living in the same repo."
readouts:
  - { value: "1 DO per group", label: "the invite code is the object's name; no account is involved", selfReported: false }
  - { value: "71 test files", label: "53 in the app and 18 in the Worker, counted in the repo", selfReported: false }
  - { value: "168 commits", label: "from 2026-12-02 to 2026-12-13, counted from git history", selfReported: false }
flow:
  caption: "How a change in a shared group travels. The server keeps the log, never the current state."
  steps:
    - { label: "Write on the phone", note: "The change is saved to local SQLite first, so the app works offline." }
    - { label: "Outbox", note: "The op is queued before the local write and removed if the write fails." }
    - { label: "Push", note: "Pending ops go to the group's Durable Object in chunks of 500." }
    - { label: "Append-only log", note: "One SQLite table of ops per invite code; a repeated op id is skipped." }
    - { label: "Pull", note: "Every other phone asks for the ops after the last one it saw." }
    - { label: "Replay", note: "Each phone applies the ops by entity id, so a repeat changes nothing." }
liveUrl: https://egala.app
order: 5
featured: true
---

## Context

Egala is a Spanish-first (es-MX) expense app that I am building as my own product. It records personal expenses by month, keeps accounts, sets budgets per category (with a 50/30/20 view), runs scheduled charges and splits expenses in groups, showing who owes whom. The public site is at https://egala.app. I make no claim here about store availability, downloads or revenue.

The repository holds the app, a Cloudflare Worker, an Astro site and the store listing. The first commit is from 2026-12-02.

## The problem

Splitwise-style apps want an account and a connection. I wanted a budget and scheduled charges in the same place for people who split a trip or a flat in Mexico, and I wanted it to work offline. Asking three friends to create accounts before the first expense is a good way to lose the group.

## Constraints

- Everything lives in SQLite on the phone and works offline. No account to start.
- A group must be shareable with people who have nothing installed yet, so identity cannot depend on sign-in.
- Nothing counts, syncs or backs up until the user accepts the privacy notice on first launch.
- I run it alone, so the backend stays small: one Worker, no servers to patch.
- The app and the Worker are different runtimes that must agree on the wire format.

## What I did

**Two sync protocols, because there are two problems.** Personal backup is one user on several phones, so it uses a per-record rule: last write wins, deletions kept as tombstones, and a phone clock more than five minutes ahead replaced by the server's time. A shared group is several people writing at once, and there I did not want the server to hold the current state and pick winners. I chose an append-only log of ops (`expense.add`, `expense.remove`, `settlement.add`, `settlement.remove`). The server stores them in order and every phone replays them.

**One Durable Object per group.** The invite code is the object's name, so the Worker finds a group with no lookup table and D1 never holds an expense. Each object has its own SQLite storage with an `ops` table where the op id is unique, so a retried push is harmless.

**Outbox first on the phone.** A local change queues its op before the local write and takes it back out if the write fails. A crash in between still reaches the server and returns on the next pull. A sync pushes pending ops, then pulls and replays by entity id, so a phone's own ops coming back change nothing.

**Invite codes instead of accounts.** Ten characters from a 30-character alphabet without look-alikes. The code is the only key: whoever has it can read and edit the group. I accepted that for friends and flatmates and rate-limited the group routes. The server also refuses an op that names a member outside the group and an expense whose shares do not add up.

**One wire contract, two runtimes.** The contract is a plain TypeScript file with no imports, and the Worker imports it by relative path. Changing a shape is a protocol change: I bump the protocol constant and keep the server accepting the previous version until installed apps update.

**Ports and adapters on both sides.** Domain and application code is plain TypeScript, and an ESLint rule bans React and Expo imports there, so the linter enforces the architecture and not my memory.

**Site and listing in the same repo.** The Astro site carries free calculators and guides and imports the same splitting code as the app, so the two cannot disagree. The store texts are plain files with a script that fails when a field is over its limit.

## Result

- A working app: personal ledger, income and cash flow, budgets, scheduled charges, optional sign-in backup, and shared groups synced by invite code.
- A public site with calculators and guides at https://egala.app, and a Worker API behind it.
- 53 test files in the app and 18 in the Worker, plus typecheck and lint, run before work is called done.

I have no usage numbers to publish.

## What I would do differently

- **Membership is fixed at creation.** There is no op to add a member. I would put membership changes into the log from day one.
- **A code cannot be revoked.** Fine for friends, not for wider use. Rotation comes first.
- **Records are plain JSON on the server.** The Worker never interprets them, but anyone with access to the Cloudflare account can read them. I would encrypt on the phone if the app grows.
- **Splits are equal only, and there is no server push.** A phone sees changes when it opens the group or refreshes.
- **Android screenshots are missing.** They must come from a real Android build, not iOS captures.

## My part

I own the product decisions, the architecture, the sync design, the Worker, the app, the site and the store listing. A coding agent wrote part of the code. I specify the work, set the constraints (the repository has instruction files and lint rules the agent must respect), review the diffs, run the checks and own what ships. The code is private for now; I am happy to walk through it in a call.
