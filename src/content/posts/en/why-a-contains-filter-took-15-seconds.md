---
title: "Why a contains filter took 15 seconds"
description: "An unanchored regex cannot use an ordinary index, so it scans. Here is how I moved it to a wildcard search index with a fallback that never mixes engines."
lang: en
translationKey: why-a-contains-filter-took-15-seconds
pubDate: 2026-12-13
tags: [databases, performance, mongodb, search]
caseStudy: en/largest-tenants-timeouts
---

A "contains" filter took about 15 seconds on our largest accounts because it was an unanchored regular expression, and a database cannot use an ordinary index to answer one. It reads every document and tests each. I moved those predicates to wildcard queries on a search index, kept the old path as an all-or-nothing fallback, and the same requests dropped to about 235 ms with identical results (my own measurement).

## What the database was doing

Take a filter like "name contains `ann`". In MongoDB terms, that is a regex without an anchor:

```js
// Simplified. Matches "ann" anywhere in the string.
db.contacts.find({ accountId, name: { $regex: "ann", $options: "i" } });
```

A B-tree index is sorted by the start of the string. It can answer "starts with `ann`" by jumping to a position. It cannot answer "contains `ann`", because the match could sit anywhere in any value, so there is no position to jump to. The case-insensitive option makes it worse, since the planner cannot use the index bounds the same way.

You can see this without guessing. Run the query with `explain("executionStats")` and compare two numbers:

```js
const plan = await db.contacts
  .find({ accountId, name: { $regex: "ann", $options: "i" } })
  .explain("executionStats");

// Simplified: read these two fields.
// plan.executionStats.totalDocsExamined
// plan.executionStats.nReturned
```

If `totalDocsExamined` is huge and `nReturned` is small, you are paying for a scan. The `accountId` equality narrows the work to one account, which is why small accounts were fine. On an account with hundreds of thousands of records, narrowing to the account is not narrowing at all.

## Other options, and why they fit worse

**A bigger server or a longer timeout.** This moves the cliff, and it makes one customer's filter everyone's latency. It does not fix the cause.

**Anchoring the regex.** "Starts with" is fast, but it changes the product. Customers asked for contains. It does not help, because a faster answer to a different question is not a fix.

**A new column of pre-split tokens.** It needs a data migration on the largest collections and a write-path change to keep tokens current. That is a lot of risk for a read problem. Too heavy for a first step.

**A wildcard query on a search index.** The search index can answer substring-style matches without reading every document, and it did not require touching the stored data. This is what I used.

## The design decision that mattered: all-or-nothing

A filter is rarely one predicate. It is several, combined. The tempting design is to send each predicate to whichever engine handles it best, then merge. I avoided that. If predicate A goes to the search index and predicate B goes to the database, the two engines can disagree at the edges about how text is normalized, how case is folded and how fresh the data is. The merged result can differ from the old one in ways nobody notices until a customer does.

So the rule is all-or-nothing. Either every predicate in the request can be served by the search index, or the entire request goes down the old path:

```ts
// Simplified.
async function findContacts(filter: Filter): Promise<Page> {
  if (canServeEntirelyFromSearch(filter)) {
    try {
      return await searchPath(filter);
    } catch (err) {
      recordFallback(err); // metric and a coded warn, no values in the message
    }
  }
  return legacyPath(filter);
}
```

Three properties follow from that shape.

1. **Results stay identical by construction.** One request is answered by one engine.
2. **A failure of the new path costs speed, not correctness.** The customer gets the old behavior.
3. **The fallback is observable.** If the new path starts failing for a class of filters, a counter shows it. A fallback nobody can see is a regression you find from a support ticket.

`canServeEntirelyFromSearch` is deliberately conservative. A predicate shape it does not know about makes it return false. Growing the set of supported shapes is a safe, incremental change. Shrinking a wrongly broad set after customers depend on it is not.

## Checking equivalence

"Identical result sets" is a claim, so test it as one: run both paths over the same filters on the same account and compare the returned identifiers, the counts and the order of a sorted request. A difference is a finding. Do not assume the old path is right; look at which one matches what the filter says.

## What I would do differently

The equivalence comparison should be a test, not a script run by hand: one that runs in CI against a seeded account, failing on any difference. A manual check proves the code was right on the day you ran it. A test keeps proving it.

I also left the user-facing symptom for later. While the filter was slow, a timeout showed as "0 results", which is worse than being slow because it looks like an answer. That deserved a fix in the first change, not the last. The full story, including how custom-attribute filters were made safe and why the first index change shipped doing nothing, is in the case study: [Fixing timeouts on the largest accounts of a B2B SaaS](/work/largest-tenants-timeouts/).
