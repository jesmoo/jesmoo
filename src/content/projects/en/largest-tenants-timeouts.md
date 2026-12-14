---
title: "Fixing timeouts on the largest accounts of a B2B SaaS"
description: "Contains filters on the largest accounts went from about 15 s to 235 ms with identical results, and timeouts stopped showing up as 0 results."
lang: en
translationKey: largest-tenants-timeouts
kind: work
context: "US B2B SaaS"
role: "Backend and full-stack engineer"
period: "2025"
stack: [TypeScript, Node.js, MongoDB, Search index]
outcome: "List and count queries on the largest accounts: about 15 s to 235 ms, same result sets, and timeouts reported as timeouts."
readouts:
  - { value: "15 s → 235 ms", label: "list and count queries on the largest accounts", selfReported: true }
  - { value: "Broken → working", label: "custom-attribute filters on accounts where they were unusable", selfReported: true }
flow:
  caption: "Each step was safe to ship alone, and each had a way back to the old behavior."
  steps:
    - { label: "Contains filter", note: "Unanchored regex scanned whole collections" }
    - { label: "Wildcard search", note: "Served by a search index, all-or-nothing fallback" }
    - { label: "Custom attributes", note: "Wildcard index plus a scan-ceiling guard" }
    - { label: "Fixed-size index", note: "Staged plan, first PR inert" }
    - { label: "Honest timeouts", note: "A timed-out filter says so" }
order: 1
featured: true
---

## Context

I work on a B2B SaaS product (US company, I am remote) where customers keep very large sets of contact records in a CRM. The largest accounts hold hundreds of thousands of records. Every screen that lists, counts or filters those records goes through the same query layer, so a slow query there is a slow product for the customers who matter most.

## The problem

Three symptoms, one root.

- A "contains" filter (find records whose field includes some text) took about 15 s on the largest accounts.
- Filters on custom attributes did not work at all on some production accounts. They timed out.
- When a filter timed out, the screen showed "0 results". A customer could read that as "nobody matches" and act on it.

The root was the same for the first two. A contains filter was an unanchored regular expression, and a database cannot use an ordinary index for that. It reads the collection. On a small account nobody notices. On the largest ones it is the whole request.

## Constraints

- No risky data migration. I did not want to rewrite or move customer data to fix a read path.
- Identical result sets. A faster answer that differs from the old one is a bug, not a win.
- It had to degrade safely. If the new path failed for any reason, the customer still had to get the old behavior.
- A search index that grows with every new custom attribute was already a capacity concern, so I could not fix the first problem by making that one worse.

## What I did

**Contains filters.** I moved contains predicates off regular expressions and onto wildcard queries served by a search index. The new path is all-or-nothing: either every predicate in the filter can be served by the search index, or the whole request goes to the old path. A mixed answer, where half the predicates come from one engine and half from the other, is how you get result sets that quietly differ. I avoided mixing for that reason.

**Custom-attribute filters.** I added a wildcard index and a guard in the query layer. The guard decides, per filter, whether it is safe to run. It serves the filter whenever at least one bounded group of predicates is under a scan ceiling, because that group narrows the work before the expensive predicates run. The guard exists so that a filter nothing bounds does not run unchecked. Raising timeouts instead would hide the problem and make one customer's filter everybody's latency.

**A fixed-size attribute index.** The existing index design added entries as customers created attributes, which is a slow-motion capacity problem. I designed a replacement whose size does not depend on how many attributes exist, and I delivered it as a staged plan across several pull requests. The first one added only inert fields and a repair index. It changed no behavior, which made it the cheapest possible thing to review, deploy and, if needed, revert. The later stages build on it. At each stage I weighed index-build capacity before starting, because building an index on the largest accounts is itself load.

**Timeouts.** A filter that times out now says it timed out. "0 results" is a claim about the data; a timeout is a claim about the system, and the screen should not mix them up.

## Result

On list and count requests for the largest accounts, response time dropped from about 15 s to 235 ms, with identical result sets. Custom-attribute filters became usable on accounts where they had been unusable. Both figures are my own measurements and have not been independently audited.

A customer who hits a limit now sees a timeout message instead of an empty table.

## What I would do differently

I would write the equivalence check before the first optimization, not during it. I compared old and new result sets as I went, but a standing test that runs both paths over the same filters and fails on any difference would have caught questions earlier and would still be protecting the code today.

I would also put the timeout message in the first change, not the last. For a while I had fixed the speed and left the misleading "0 results" in place, and that was the more harmful of the two symptoms.

## My part

I found the problem from production behavior, root-caused it, made the design decisions (all-or-nothing fallback, the scan-ceiling rule, the staging order) and owned the rollout. Part of the code was written by a coding agent working from my specifications. I specified, constrained, reviewed and verified it, and I own the production decisions. Related write-ups: [Why a contains filter took 15 seconds](/blog/why-a-contains-filter-took-15-seconds/), [Stage an index change so the first PR does nothing](/blog/stage-an-index-change/) and [Never let input choose query operators](/blog/never-let-input-choose-query-operators/).
