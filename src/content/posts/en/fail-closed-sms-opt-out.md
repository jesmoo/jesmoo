---
title: "Fail closed: an SMS opt-out that never defaults to contactable"
description: "Store SMS opt-outs by phone number, apply STOP to every record on it, and treat a failed lookup as a refusal. Plus per-channel eligibility."
lang: en
translationKey: fail-closed-sms-opt-out
pubDate: 2026-12-13
tags: [messaging, consent, backend, reliability]
caseStudy: en/consent-fails-closed
---

Key the SMS opt-out on the phone number, not on the record that received the STOP, and apply it to every record that shares the number. When the consent check itself fails, refuse the action: a failed lookup must never mean "contactable".

This is engineering practice from a messaging product I worked on, not legal advice. Rules on consent vary by country and by message type, so ask counsel what applies to you. What follows is only about how to build the system so that whatever the rule is, the code cannot quietly break it.

## Why the record is the wrong key

A CRM keeps records for people. A person can have more than one record, and two records can carry the same phone number: a duplicate, or a line that two people share.

If STOP is stored on the record that received the message, the other records on that number stay contactable. The next campaign texts a person who just told you to stop. Nothing in the data says anything is wrong.

The fix is to make the number the unit of consent for SMS. A suppression list holds numbers. Every send, campaign or one-to-one, checks the list before it goes out. START removes the number from the list, so texting resumes only when the person asks.

```ts
// simplified
async function canTextNumber(number: string): Promise<boolean> {
  const suppressed = await suppressionList.has(normalize(number));
  return !suppressed;
}
```

Normalize the number the same way on write and on read. A list that stores `+52 33 ...` and a check that looks up `5233...` is a list that never matches.

## Fan the STOP out, inside the time limit

Putting the number on the list blocks sending. You usually want more: the records themselves should show that they are opted out, so the UI and the reports agree with the list.

An inbound STOP arrives on a webhook with a time ceiling. If many records share the number, updating all of them in one invocation can run out of time and stop half done. So the work runs in bounded slices.

```ts
// simplified
async function applyStop(number: string, cursor?: string) {
  await suppressionList.add(normalize(number)); // idempotent
  const page = await records.findByNumber(number, { after: cursor, limit: SLICE });
  await records.markSmsOptedOut(page.items.map((r) => r.id));
  if (page.next) await continueLater(number, page.next);
}
```

Three properties matter more than the exact slice size. Each slice is idempotent, so a retry does no harm. Each slice fits comfortably inside the ceiling. And the work can continue from a cursor, so a failure in slice four does not erase slices one to three.

## Make a failed lookup refuse

The rule that gives the post its title is the smallest one. When a new record is created, the code checks the suppression list. If that check throws or times out, the create fails.

The alternative is to create the record and mark its consent as "unknown". It looks gentler. It is also one forgotten branch away from an `if (!optedOut)` that treats unknown as fine. A refused create is noisy. Noise gets noticed and fixed. A silent default does not.

```ts
// simplified
async function createRecord(input: NewRecord) {
  const suppressed = await suppressionList.has(normalize(input.phone)); // may throw
  return records.insert({ ...input, smsOptedOut: suppressed });
}
```

There is no `try/catch` that swallows the error and carries on. If the lookup throws, the caller sees an error and retries. The cost of a false "no" is a retry. The cost of a false "yes" is a message to someone who said stop.

## One flag cannot hold two answers

The second problem was a single exclusion flag. Setting it meant "do not contact this person", and it was being set when someone declined marketing SMS. The side effect: that person also disappeared from email, a channel they never refused.

I split it into three tiers. Overall exclusion removes a person from everything. Eligibility is then decided per channel, so SMS and email each have their own answer. A person who declines marketing SMS is ineligible for SMS and still reachable by email.

```ts
// simplified
type Eligibility = { excluded: boolean; sms: boolean; email: boolean };

const canSend = (e: Eligibility, channel: "sms" | "email") =>
  !e.excluded && e[channel];
```

Customers care about this more than it looks. A model that loses email reach when SMS is declined is a model they will work around.

## Backfill the history without making it worse

Old opt-outs had to enter the new model. The migration is dry-run by default, additive and safe to repeat. Additive means it only adds suppression entries and never removes one. Safe to repeat means running it twice gives the same state. Dry-run by default means the first run only reports what it would do, and a real run needs an explicit confirm flag.

```bash
# simplified: reports what it would add, changes nothing
node backfill-optouts.js

# applies the same plan
node backfill-optouts.js --confirm
```

Read the dry-run output before confirming anything. A backfill that can only add is the right shape here, because the one mistake you cannot afford is removing a suppression.

## What I would do differently

I would write the failure cases as a test list first: lookup throws, number with many records, START after STOP, a slice that dies halfway, a number written in two formats. Finding them while building works, but it is slower than listing them.

I would also put a metric on the fan-out. Bounded slices keep the handler safe, and they turn "how long until every record is updated" into a question that needs a number on a dashboard, not a guess.

The full story, including the constraints and the backfill, is in the case study: [Messaging consent that fails closed](/work/consent-fails-closed/).
