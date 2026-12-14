---
title: "Messaging consent that fails closed"
description: "SMS opt-outs moved to a phone-number suppression list, so STOP reaches every record on a number and a failed check never means contactable."
lang: en
translationKey: consent-fails-closed
kind: work
context: "US B2B SaaS"
role: "Backend engineer"
period: "2025"
stack: [TypeScript, Node.js, Webhooks, Data migrations]
outcome: "Opt-outs are enforced per phone number, and customers keep email reach when someone declines SMS."
readouts: []
flow:
  caption: "Simplified path of an inbound STOP and of a new record created on a suppressed number."
  steps:
    - { label: "Inbound STOP", note: "Number goes onto the suppression list first" }
    - { label: "Fan out in slices", note: "Every record on the number, bounded per run" }
    - { label: "Create checks the list", note: "A failed lookup fails the create" }
    - { label: "Per-channel eligibility", note: "SMS and email decided separately" }
order: 2
featured: true
---

## Context

The product sends marketing and one-to-one SMS and email on behalf of customers. Each message goes to a person who may have several records in the CRM, and some of those records share a phone number.

A consent bug in a messaging product is a complaint from a real person who asked us to stop. My work covered the data model through the backfill of old opt-outs.

## The problem

Two gaps, one about numbers versus records and one about a flag that meant too much.

First, a STOP reply was applied to the record that received it. If another record shared that number, it stayed contactable, and a later campaign could text the same person who had just opted out.

Second, a single exclusion flag carried too many meanings. Declining marketing SMS also removed the person from email, because the one flag could not say which channel was refused. Customers lost reach they were entitled to keep.

## Constraints

- Inbound webhooks run under a handler time ceiling. A STOP that fans out to many records cannot do all the work in one invocation.
- Backfills touch production data. Anything I ran had to be safe to run twice and had to show its effect before it changed anything.
- A failed consent check must never default to "contactable". The cost of a false "yes" is a complaint; the cost of a false "no" is a retry.
- Customers expect SMS consent to be respected without losing their email audience.

## What I did

**Suppression by phone number.** The opt-out lives on a suppression list keyed by the number, not on a record. All campaign and one-to-one SMS checks the list. START removes the number again, so texting resumes only when the person asks for it.

**STOP fan-out in bounded slices.** Doing the whole fan-out inside the webhook handler does not work: with many records on one number it would hit the time ceiling and leave the work half done. The per-record updates run in bounded slices that each fit inside the handler ceiling, so the work is finished across runs instead of in one.

**A failed lookup fails the create.** When a new record is created, the code checks the suppression list. If that lookup errors, the create errors too. The alternative is to create the record and mark it "unknown", which I did not do: an unknown state is one bug away from being treated as contactable. Failing the create is noisy, and noise is the point.

**Three-tier eligibility.** I replaced the single flag with a model that separates overall exclusion of a person from eligibility per channel. Overall exclusion removes the person from everything. Per-channel eligibility says whether SMS or email may be used. Declining marketing SMS now changes the SMS answer and leaves email alone.

**A backfill that is careful by default.** Historical opt-outs needed to enter the new model. The migration is dry-run by default, additive (it only adds suppression entries, never removes anything) and safe to repeat. Running it for real requires an explicit confirm flag. A dry run reports what it would add, so it can be reviewed before anyone confirms.

**Contactability in the UI.** The interface shows whether a person can be reached and on which channel, so a customer does not have to guess why a message did not go out.

## Result

The consent work shipped end to end: the suppression list, the STOP and START handling, the fan-out, the three-tier model, the backfill and the UI. An opt-out now holds for every record on the number, and customers keep email reach while SMS consent is respected.

I have no before-and-after complaint numbers and I am not going to invent them. The result is a behavior I can state and defend: a failed check stops the action instead of allowing it.

## What I would do differently

I would write the "fails closed" rule down as a test list before the first line of code, not discover each case while building. The cases are cheap to enumerate: lookup errors, a number with many records, START after STOP, a slice that fails halfway.

I would also add an alert on the fan-out falling behind. Bounded slices keep the handler safe, but they make "how long until every record is updated" a question that needs a number on a dashboard.

## My part

I worked on the design, the implementation and the backfill, including the failure rules. This is engineering practice, not legal advice; the legal reading of consent rules belongs to counsel.

A longer write-up of the failure rules is in [Fail closed: an SMS opt-out that never defaults to contactable](/blog/fail-closed-sms-opt-out/).
