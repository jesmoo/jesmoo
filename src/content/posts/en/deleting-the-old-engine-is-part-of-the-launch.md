---
title: "Deleting the old engine is part of the launch"
description: "A launch is not done until the old path is gone. How I stopped the legacy engine, served the new one on every read and retired the flag."
lang: en
translationKey: deleting-the-old-engine-is-part-of-the-launch
pubDate: 2026-12-13
tags: [legacy-code, migrations, reliability, feature-flags]
caseStudy: en/one-engine-not-two
---

A launch is not finished when the new system serves traffic. It is finished when the old one is gone: stopped, deleted, with its data and its flag removed. Until then you maintain two systems and call it one.

I did this after a new matching engine launched. I stopped the legacy matching engine, served the new one on every read, deleted the old batch-tracking data, retired the rollout flag and added an alert for sustained fallback. One pull request removed tens of thousands of lines across more than 200 files (counted). The full story is in the case study, [One engine instead of two](/work/one-engine-not-two/). This post is about the reasoning.

## Why the old path survives

Nobody decides to keep two engines. It happens because each step toward deleting one has a reason to wait.

- The launch itself used all the attention.
- The old path is "the rollback".
- Deleting code feels riskier than leaving it, so leaving it wins every meeting.
- The cost of keeping it is spread thin: a little slower review here, a little more test time there.

The cost of deleting is concentrated in a single moment. That is why the old engine lives on. The cost of keeping it is bigger, but nobody sees it on one day.

## What I did, in order

The order is the point. Each step leaves the system working and gives me a chance to stop.

1. **Stop the old engine.** Do this before deleting anything. If something still depends on it, you find out while the code and the data are still there.
2. **Serve the new engine on every read.** This is the step that creates "one engine". No read decides between two paths any more.
3. **Delete the old engine's data.** Mine had batch-tracking collections. With nothing writing to them and nothing reading from them, they were only a liability.
4. **Retire the rollout flag.** A flag with one live branch is a trap. Someone will flip it later and expect an effect.
5. **Alert on sustained fallback.** Here is a simplified version of the idea.

```ts
// Simplified: count fallbacks over a window, alert only when sustained.
type Window = { start: number; fallbacks: number; total: number };

function shouldAlert(w: Window, minRequests: number, maxRatio: number): boolean {
  if (w.total < minRequests) return false; // too little traffic to judge
  return w.fallbacks / w.total > maxRatio;
}
```

A single fallback is normal. A sustained one is the signal. The `minRequests` guard stops a quiet hour from paging anyone.

## Why not keep the old engine as a rollback

I did not keep it, for two reasons.

First, a rollback is only real if it works. An engine that nobody runs, fed by data that nobody maintains, drifts. By the time you need it, it is a different system from the one you remember.

Second, the safety it provides is mostly psychological. What actually protects you is a window of operation on the new path alone, plus an alert that tells you when the new path is struggling. I wanted that window before I called the migration done.

## One big pull request

The deleting change was large, and I kept it as one. Splitting it into many small pull requests would have left the codebase in half-removed states, with code that looked alive and was not.

A change that removes one concept is easier to review than many changes that each remove a fragment. The review question is not "is every removed line wrong". It is "what is left, and does anything still call what I removed". Searching for references and running the test suite answers that better than reading a diff line by line.

## The same habit, elsewhere

Deleting the old path belongs with a few other reliability habits I try to apply the same way.

- **Start from production.** Several of my reliability tickets came from production observability, not from a backlog: schema poison loops that kept retrying the same bad message, and a consumer that committed an offset for messages it never handled, so they were lost without a trace.
- **Fence the fix.** After the fix comes the index, guard or alert that keeps it fixed.
- **Collapse duplicates with the database.** When duplicate records existed, I added unique indexes and a migration that repointed dependent records before deleting the losers. A dry run on production came first, and I reviewed every choice of survivor.

None of these is clever. They are the boring part of finishing a change.

## What I would do differently

I would plan the deletion before the launch, not after. The list was obvious in hindsight: the engine, its data, its flag. If it had been a ticket with an owner and a target window on launch day, the two engines would have coexisted for less time.

I would also write the exit criteria for the new-engine-only window in advance: what "clean" means, how long, and what the alert must stay quiet about. A written definition would make the call faster and easier to defend.

For anything with a flag, I would also put the removal in the same plan as the flag's creation. A flag is a loan. The repayment date should exist from the day it is introduced.

The case study has the sequence and my part in it: [One engine instead of two](/work/one-engine-not-two/).
