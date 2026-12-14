---
title: "Stage an index change so the first PR does nothing"
description: "How I shipped a new attribute index in stages, starting with a pull request that changes no behavior, and why big index builds need a capacity check."
lang: en
translationKey: stage-an-index-change
pubDate: 2026-12-13
tags: [databases, indexing, deployment, mongodb]
caseStudy: en/largest-tenants-timeouts
---

Ship an index change in stages, and make the first stage a pull request that changes no behavior. Mine added inert fields and a repair index only, so I could review it, deploy it and revert it with almost no risk, and every later stage had a proven base.

## The problem it solved

A search index we used for custom attributes grew with every new attribute a customer created. That is a capacity problem on a timer: the more customers customize, the larger the index, the slower the builds and the heavier the memory. I wanted a design whose size does not depend on how many attributes exist.

The catch is that changing an index design on large collections touches three things at once: the data shape, the index definition and the read path. Do all three in one deploy and a bug in any of them looks like a bug in all of them.

## The staging plan

I split it into several pull requests, each one safe to ship alone. Only stage 1 is exactly what I shipped first; the later stages are the plan in outline.

**Stage 1: add, do not use.** Add the new fields to the write path and add a repair index. Nothing reads them yet. If it breaks, the old behavior is untouched because nothing depends on the new fields.

**Stage 2 and later: fill and verify.** Populate the new fields for existing records, then check them against the old source of truth before anything reads them.

**Last: switch reads, then retire the old design.** Reads move to the new index only after the data has been verified, with a way back, and the old index is removed only after the new one has carried real traffic.

The order matters more than the exact number of stages. Each stage answers one question, and the next one starts only after that answer is yes.

A simplified version of the first stage looks like this:

```ts
// Simplified. Stage 1: write the new field, read nothing from it.
async function saveAttribute(record: Record, attr: Attr): Promise<void> {
  await db.records.updateOne(
    { _id: record.id },
    {
      $set: {
        [`attributes.${attr.key}`]: attr.value, // existing behavior
        attributeSearch: toFixedShape(record), // new, inert: no reader yet
      },
    },
  );
}
```

And the matching rule for the review: any read of `attributeSearch` in this PR is a reason to reject it.

## Why "the first PR does nothing" is the point

A change that does nothing is the cheapest possible thing to review. A reviewer can check the claim "no reader depends on this" with a search through the code, which is a fact you can verify, not a judgment about performance. It is also the cheapest to roll back, because there is nothing to roll back to.

It also gives you something real to look at before the risky part. The new fields exist in production, written by real traffic. You can inspect them, measure their size and find the edge cases (empty values, odd characters, very long strings) while nobody depends on them. A bug found at this point is a ticket. A bug found after the switch is an incident.

## Index builds are load, so count capacity first

Building an index on a large collection is not free. It reads the collection and writes the index, and it competes with live traffic for I/O, memory and, for a search index, build slots. On small collections you never think about it. On the largest accounts' collections it is a production event.

Before each stage that builds anything, ask three questions:

1. Can the cluster take the build at this time of day, with the current traffic?
2. If the build is slow or fails, what does the customer see? (In stage 1 the answer was "nothing", which is the point.)
3. Can I stop it, and what state does that leave behind?

If the answers were unclear, the stage waited. A repair index belongs in the early stage for the same reason: it is the thing that lets you fix data you find to be wrong without a heavier operation later.

## What this does not protect against

Staging protects you from coupling several risks in one deploy. It does not protect you from a wrong design. If the fixed-size shape cannot answer the queries customers run, you learn that late, after several stages of work. Checking the query shapes against the design before stage 1 reduces that risk but does not remove it. The honest cost of staging is that it takes longer in calendar time, because each stage has to be shipped, observed and accepted.

## What I would do differently

I would write down the exit condition for each stage before starting, not as I reach it. "Stage 2 is done when the new field matches the old source for every record we check" is a sentence that should exist in the plan, with a script that evaluates it. Checks kept in your head are easy to skip. A plan whose gates are written is one a teammate can pick up, and one you cannot talk yourself past on a tired day.

I would also decide the rollback for the final stage earlier. Switching reads is the one stage with a customer-visible effect, and "we can revert the deploy" is only a rollback if the old index still exists. Keeping it until the new one has carried real traffic is cheap insurance. The wider story, including the contains-filter work this fed into, is in the case study: [Fixing timeouts on the largest accounts of a B2B SaaS](/work/largest-tenants-timeouts/).
