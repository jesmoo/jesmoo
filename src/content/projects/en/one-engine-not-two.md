---
title: "One engine instead of two: removing the legacy matching engine"
description: "After a new matching engine launched, I stopped the legacy one and deleted it, leaving one read path to maintain and test."
lang: en
translationKey: one-engine-not-two
kind: work
context: "US B2B SaaS"
role: "Software Engineer"
period: "2025"
stack: [TypeScript, Node.js, MongoDB]
outcome: "One read path instead of two; a single pull request deleted tens of thousands of lines across 200+ files."
readouts:
  - { value: "200+ files", label: "touched by the single pull request that did the deleting", selfReported: false }
  - { value: "30,000+ lines", label: "removed in that same pull request", selfReported: false }
  - { value: "1 read path", label: "left to maintain and test after the legacy engine was removed", selfReported: false }
flow:
  caption: "The cleanup that follows a launch, in the order I treated it."
  steps:
    - { label: "Stop the legacy engine", note: "It no longer runs, so nothing keeps feeding the old path." }
    - { label: "Serve the new engine on every read", note: "No read decides between two engines any more." }
    - { label: "Delete batch-tracking data", note: "The old engine's bookkeeping goes with it." }
    - { label: "Retire the rollout flag", note: "A flag with only one live branch is dead weight." }
    - { label: "Alert on sustained fallback", note: "Fallback to the old path is visible, not silent." }
order: 3
featured: true
---

## Context

I work on a B2B SaaS product. A new matching engine had launched, and the legacy matching engine was still running next to it. The launch was done in the sense that customers were served by the new engine. It was not done in the sense that mattered to the codebase: two engines were still alive.

## The problem

Two engines meant two code paths to maintain and two sets of behavior to test. Every change near matching had to answer a question nobody wanted to ask: does this also apply to the legacy path? The old engine also had its own batch-tracking data, which something had to keep writing and something had to keep reading. A rollout flag still decided which engine a read should use.

None of that is an outage. It is a slow tax, and it gets collected on every future change.

## Constraints

- I needed a window of new-engine-only operation before declaring the migration finished. Deleting code on the day of a launch is not a plan.
- Deletion is hard to undo once data is gone. The order of steps mattered more than the speed.
- The change was large. Anything that removes that much code has to stay reviewable.
- If the new engine ever fell back to the old path, I wanted to hear about it from an alert, not from a customer.

## What I did

I treated the cleanup as part of the launch and sequenced it so that each step was safe on its own.

1. **Stopped the legacy engine.** It stopped running before anything was deleted. If something still depended on it, I wanted that to show up while the code and data still existed.
2. **Served the new engine on every read.** After this step no read path chose between engines. This is the step that actually creates "one engine"; the rest is cleanup.
3. **Deleted the batch-tracking data.** The legacy engine kept its own batch-tracking collections. With no engine writing to them and no read depending on them, they had no reason to exist.
4. **Retired the rollout flag.** A flag whose old branch is gone is a trap: someone will eventually flip it and expect something to happen.
5. **Added an alert on sustained fallback.** A short fallback is normal behavior. A sustained one means the new path is not carrying its weight, and the alert makes that visible.

The alternative was to keep the legacy engine around "just in case". I did not, because the cost was paid every day and the safety it bought was mostly imaginary: once the data it depends on is old, a rollback to it is not a rollback to a working system. The alert on sustained fallback gave me a better signal than a dormant engine would have.

The deleting pull request was big on purpose. Splitting it into dozens of small ones would have left the codebase in half-removed states, with dead code that looked live. One change that removes one concept is easier to review than many that each remove a fragment. Reviewing it meant checking what remained and what called what, not reading every removed line.

## Result

- One read path to maintain and test.
- A single pull request touched more than 200 files and removed tens of thousands of lines (counted).
- The batch-tracking data and the rollout flag are gone.
- A fallback to the old path now raises an alert once it is sustained.

I have no before-and-after figures for build time, test time or incident counts, so I am not claiming any.

## What I would do differently

I would plan the deletion before the launch, not after it. The deletion list was obvious in hindsight: the engine, its data, its flag. If it had been a ticket created on launch day, with an owner and a target window, the two engines would have coexisted for less time.

I would also write down the exit criteria for the new-engine-only window in advance. A written definition of "clean" would have made the decision faster and easier to defend.

## My part

I owned the decision to delete and the sequencing of the steps, the monitoring that made the deletion safe to do, and the review and verification of the result. A pull request of that size is mostly removal. I do not claim to have hand-written every line of a change that big. I specify, constrain, review and verify, and I own the production decisions.

The related write-up is [Deleting the old engine is part of the launch](/blog/deleting-the-old-engine-is-part-of-the-launch/).
