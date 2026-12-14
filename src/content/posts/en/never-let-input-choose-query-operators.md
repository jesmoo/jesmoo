---
title: "Never let input choose query operators"
description: "Allowlist the query operators a caller may use, cap server-side time, and accept that some callers will get a deliberate 400. A practice I apply in production."
lang: en
translationKey: never-let-input-choose-query-operators
pubDate: 2026-12-13
tags: [security, apis, databases, validation]
caseStudy: en/largest-tenants-timeouts
---

If a search endpoint lets the caller's JSON become part of a database query, the caller chooses the operators, and that is more power than a filter needs. Allowlist the operators and options a caller may use, put a server-side time limit on every query, and accept that tightening an existing endpoint will break some callers with a deliberate 400.

This is general practice, and I have applied it in production. The examples below are generic and written fresh for this post.

## What goes wrong

Many APIs accept a filter object and pass it close to the database, because it is convenient:

```ts
// Anti-pattern, simplified.
app.post("/search", async (req, res) => {
  const rows = await db.items.find({ accountId, ...req.body.filter }).toArray();
  res.json(rows);
});
```

The caller can now send `{ "name": { "$regex": "(a+)+$" } }`. Two things can happen. A pattern with catastrophic backtracking burns CPU on every document. A pattern that cannot use an index forces a full scan of a large collection. Either is a denial of service that costs one cheap request to start. Operators such as `$where` or an aggregation stage that you never meant to expose make it worse.

Regex is not the root issue. The shape of the query is a decision for the server, and the input should only fill in values.

## The practice, in four parts

**1. Parse into a closed vocabulary.** Define the operators the endpoint supports, and reject everything else at the boundary.

```ts
// Simplified. A closed set of operators per field type.
const ALLOWED = {
  string: ["eq", "ne", "in", "startsWith", "contains"],
  number: ["eq", "ne", "gt", "gte", "lt", "lte", "in"],
} as const;

const clause = z.object({
  field: z.enum(FILTERABLE_FIELDS),
  op: z.string(),
  value: z.unknown(),
});
```

Here `contains` is a name in your vocabulary, and your code decides how to run it (escaped, bounded, or on a search index). The caller never writes a regex. The mapping from name to query lives on the server.

**2. Do not accept options you did not design.** A regex's flags, a collation, a hint, a sort that ignores your indexes: each is a control the caller should not hold. If an option is useful, add it to the vocabulary on purpose.

**3. Escape user text as data.** When a value ends up inside a pattern, escape the metacharacters so that `.` or `(` in a name is a character, not syntax. It also removes a quieter failure: legitimate input that contains a parenthesis makes a query error out.

**4. Put a time limit on the server.** Validation reduces the surface, and it does not make every legal query cheap. Set a maximum execution time on the query itself, so the database stops it, not the client's patience:

```ts
// Simplified. The limit is a named configuration value.
const rows = await db.items
  .find(query)
  .maxTimeMS(config.queryBudgetMs)
  .toArray();
```

Then handle the timeout explicitly. A query that hits the budget should return a clear timeout response, not an empty list. "No results" and "we gave up" are different statements, and a screen that shows the first when the second is true teaches people to trust bad data.

## The deliberate 400

Tightening an existing endpoint is a breaking change for anyone who relied on the loose behavior. Some of those callers were using the freedom legitimately, a partner integration or an internal tool. You have two options: keep the loose path alive forever, or break it on purpose and say so.

I prefer breaking it on purpose, with three habits:

- **Return a precise error.** A 400 that names the rejected operator and lists the allowed ones is a bug report the caller can act on. A generic "invalid request" generates a support thread.
- **Document the break where callers will read it.** Put it in the changelog and the pull request description, with the migration path for each rejected form.
- **Find the callers first.** Search the code you control and, for external callers, check request logs for the operators you are about to reject, so you know whose requests will start failing.

A deliberate 400 is cheap. An exploitable endpoint is not, and an accidental break that nobody announced is the worst of both.

## Tradeoffs I accept

An allowlist is less flexible. Someone will ask for an operator that is not there, and the answer is to add it to the vocabulary with the bounds it needs, which is more work than letting the string through. I accept that. Flexibility that the server cannot reason about is not a feature.

The time limit can also cut off a legitimate slow query. That is the right outcome for an interactive endpoint, and the fix is a better index or a different path, not a longer limit. I covered one case of that in [Why a contains filter took 15 seconds](/blog/why-a-contains-filter-took-15-seconds/).

## What I would do differently

Start with the allowlist on any new endpoint that accepts filters, because the cost on day one is a small schema and the cost later is a breaking change with callers to chase.

I would also test the rejections as carefully as the accepts. A table of hostile inputs (nested operators, oversized arrays, patterns with backtracking, unexpected types) belongs in the test suite, so loosening the schema by accident fails a test. The related performance work is in the case study: [Fixing timeouts on the largest accounts of a B2B SaaS](/work/largest-tenants-timeouts/).
