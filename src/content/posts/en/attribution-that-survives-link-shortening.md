---
title: "Attribution that survives link shortening"
description: "Campaign attribution breaks in three places: shortened links, returning contacts and campaigns sent before tracking. How I handled each."
lang: en
translationKey: attribution-that-survives-link-shortening
pubDate: 2026-12-13
tags: [attribution, sms, backfill, data-modeling]
caseStudy: en/campaign-attribution
---

Attribution fails in three predictable places: the link gets shortened and loses its campaign id, a returning contact is excluded from the count, and the campaign was sent before tracking existed. Fix each one on its own terms, and keep the totals customers already use unchanged.

I worked through all three on a messaging product that sends email and SMS campaigns for customers. The case study has the short version: [Campaign attribution that survives SMS link shortening](/work/campaign-attribution/). This post is the how.

## Break 1: the shortened link

A campaign link carries its identity as a parameter:

```txt
https://example.com/form?campaign=c_123&channel=sms
```

SMS messages are short, so the link goes through a shortener. The message then contains something like `https://sho.rt/Ab3x`. Whether `campaign=c_123` survives depends on how the shortener stores and redirects the original URL, and that is not something you control.

There are two ways to deal with that.

**Trust the parameter.** Send the full URL, let the shortener redirect, read the parameter on arrival. It works in a demo. It fails the first time a redirect drops or rewrites the query string, and the failure is silent: the conversion happens, nobody records which campaign it belongs to, and the report shows a smaller number than reality.

**Carry the id yourself.** Make the identity part of what you control, so the landing side can recover the campaign without relying on the redirect preserving anything. Either way, the campaign identifier has to come out the other side of the shortened SMS link.

Whichever you pick, test it against the real service. A simplified version of the check:

```ts
// Simplified: send a tracked link through the real shortener,
// follow it, and assert the campaign id arrives.
it("keeps the campaign id through the shortener", async () => {
  const short = await shortener.create(trackedUrl("c_123"));
  const landed = await followRedirects(short);
  expect(readCampaignId(landed)).toBe("c_123");
});
```

This is the test to write first.

## Break 2: the returning contact

A campaign to re-engage existing contacts has a built-in problem. The people it reaches are already in the system, and a common rule says records that already exist do not count as new. If your funnel applies that rule, a campaign that brought someone back gets no credit.

The tempting fix is to remove the rule. Don't. Existing screens count visible records only, and customers compare those totals across screens. Change the definition and every number they trust moves.

The better move is to separate two questions:

- Funnel totals answer "how many visible records are at each stage?" They stay visible-only.
- Campaign breakdowns answer "which campaign did this person come through?" They credit returning contacts that the funnel hides.

The nightly snapshot does the crediting, so the breakdown reads a stored credit instead of recomputing it per request. The cost is one difference you have to explain: a campaign can show a conversion that the funnel does not count. I think that is the right trade, because the two numbers answer different questions. It is still a cost, and the product should explain it where the numbers appear.

A sketch of the shape:

```ts
// Simplified: two readers over the same events, different rules.
const funnelTotal = events.filter(e => e.visible).length;

const byCampaign = groupBy(
  events, // includes records the funnel hides
  e => e.campaignId,
);
```

## Break 3: campaigns that predate tracking

Old campaigns have no attribution because nothing recorded it. You cannot re-send them. You can only look at data that already exists and credit past contacts to the campaigns they plausibly came through.

That is a backfill, and a backfill touches production data, so I hold it to the same rules every time:

- Dry-run by default. The real run needs an explicit confirm flag.
- Additive. It writes new credit and never rewrites existing records.
- Safe to repeat. Running it twice gives the same state as running it once.

```bash
# Simplified usage
node backfill-attribution.js            # dry run: prints what it would credit
node backfill-attribution.js --confirm  # applies the changes
```

The dry run is the part people skip. It is also the part that lets someone review a sample of proposed credits before anything changes. If the proposed credits look wrong, you fix the matching and run the dry run again, with nothing to undo.

## The warning that catches the rest

None of this helps if a campaign goes out with a link that has no tracking parameters. The campaign sends, the conversions arrive, and the attribution is empty. I added a warning for that case so the gap is visible while it can still be fixed. A check at the moment of sending costs little. The same gap found a week later, in a report, is a lost campaign.

## What I would do differently

Write the shortener test before any of the fix. The identifier is the only piece that depends on a system I do not control, so it needs an automated check that runs against the real service. I would also put the explanation of funnel totals versus campaign breakdowns inside the product, next to the numbers, so nobody learns it from a support thread.

I also did not measure customer behaviour before and after, so I make no claim about it. What I can say is narrower: customers can now see which campaign produced a conversion, on the list and in the export, and the totals they already used did not move.

On the process: I specified the constraints, reviewed and verified the work, and a coding agent wrote part of the code. The decisions about what to credit, what to leave alone and how to run the backfill were mine to make and mine to own.

For the full write-up, see the [case study](/work/campaign-attribution/).
