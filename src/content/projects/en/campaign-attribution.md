---
title: "Campaign attribution that survives SMS link shortening"
description: "Customers can see which campaign produced each conversion, on the list and in exports, including returning contacts and older campaigns."
lang: en
translationKey: campaign-attribution
kind: work
context: "US B2B SaaS"
role: "Full-stack engineer: specified, built with a coding agent, verified"
period: "2025 to 2026"
stack: [TypeScript, Node.js, React, MongoDB]
outcome: "Per-campaign conversions on the list and in exports, credited correctly for returning contacts and for campaigns sent before tracking."
readouts: []
flow:
  caption: "How a campaign id travels from the send to a per-campaign conversion count."
  steps:
    - { label: "Send", note: "The campaign id goes out as a tracking parameter on the link." }
    - { label: "Shorten", note: "The SMS link is shortened; the id has to survive." }
    - { label: "Credit", note: "Returning contacts are credited to the campaign they came through." }
    - { label: "Report", note: "Counts appear on the campaigns list and in the export." }
order: 4
---

## Context

The product sends email and SMS campaigns on behalf of customers, often to re-engage people who already exist in the customer's CRM. Customers want one answer from the campaigns screen: which campaign produced the result?

## The problem

Customers could not see that answer. The campaigns list did not show conversions per campaign, and three gaps made any number untrustworthy:

- SMS links get shortened, and the campaign identifier had to survive that step.
- Returning contacts, people who were already in the system, were dropped from the funnel by a default exclusion rule, so a campaign that brought them back got no credit.
- Campaigns sent before tracking existed had no attribution at all.

A link without tracking parameters also produced no attribution, with no warning to the person sending it.

## Constraints

- Totals had to stay consistent. Existing screens count visible records only, and customers already compare those totals across screens. Changing them to make attribution easier would have broken numbers people already rely on.
- Old campaigns could not be re-sent or re-tracked. Anything done for them had to work from data that already existed.
- Links get shortened, so the design could not assume a query string comes through intact.
- A backfill runs on production data, so it had to be safe to run twice.

## What I did

**Keep the id through shortening.** The campaign identifier is now preserved through shortened SMS links. Treating the link as a plain URL and hoping the parameter survives would work until the first shortened link drops it, and the failure would be silent: conversions simply go uncounted.

**Credit returning contacts without moving the totals.** The default exclusion rule hides some records from the funnel. I left the rule in place. The nightly snapshot now credits those hidden contacts to the campaign they came through, and the campaign breakdown reads that credit. Funnel totals stay visible-only, and campaign breakdowns credit the correct campaign. The cost is one difference to explain: a campaign can show a conversion that the funnel does not count. I accepted that because the alternative changed totals customers already use.

**Add the counts where customers look.** Conversion counts per campaign now show on the campaigns list and in the export.

**Backfill old campaigns.** Past contacts are credited to campaigns sent before tracking existed. Like every production backfill I write, it is dry-run by default, additive and safe to repeat, so a wrong run can be inspected before it changes anything.

**Warn about untracked links.** When a link is missing its tracking parameters, the product now warns, so the gap shows up while it can still be fixed.

## Result

Customers can answer "which campaign produced this?" from the list and from the export. Returning contacts are credited to the campaign they came through, older campaigns have attribution, and an untracked link is flagged. Nearly all the tickets in the effort were closed (counted in the work tracker). I have no before-and-after figure for customer behaviour, so I do not publish one.

## What I would do differently

I would write the shortening test first. The identifier is the one piece that depends on a system I do not control, so it deserves an automated check that sends a link through the real service and asserts the id on the other side. It would guard the fix against a change in that service.

I would also explain the gap between funnel totals and campaign breakdowns inside the product, next to the numbers, instead of leaving it to be learned.

## My part

I picked the approach and wrote the constraints: consistent totals and a repeatable backfill. I verified the result in a verification environment. A coding agent wrote part of the code. I reviewed it, and I own the production decisions, including the choice to leave the funnel totals alone.
