---
title: "Messaging consent that fails closed"
description: "SMS opt-outs designed around a phone-number suppression list, STOP and START handling, and per-channel eligibility. A failed check refuses."
lang: en
translationKey: consent-fails-closed
kind: work
context: "US B2B SaaS"
role: "Backend engineer"
period: "2025"
stack: [TypeScript, Node.js, Webhooks, Data migrations]
outcome: "Opt-outs hold per phone number, and eligibility is decided separately for SMS and email."
readouts: []
flow:
  caption: "Simplified path of an inbound STOP and of a new record created on a suppressed number."
  steps:
    - { label: "Inbound STOP", note: "Number goes onto the suppression list first" }
    - { label: "Fan out in slices", note: "Every record on the number, bounded per run" }
    - { label: "Create checks the list", note: "A failed lookup refuses the create" }
    - { label: "Per-channel eligibility", note: "SMS and email decided separately" }
order: 2
featured: true
---

## Context

The product sends marketing and one-to-one SMS and email on behalf of customers. Each message goes to a person who may have several records in the CRM, and some of those records share a phone number.

A messaging product needs opt-outs that hold per phone number, not per record, and eligibility decided per channel. I designed that model, from the data model through the backfill of existing opt-outs.

## Design goals

- An opt-out belongs to the phone number, so it applies to every record that shares it.
- Consent is decided per channel: declining SMS must not change what is allowed over email.
- A consent check that cannot answer must refuse, never allow.
- Anything that touches existing data must be safe to run twice and must show its effect before it changes anything.

## Constraints

- Inbound webhooks run under a handler time ceiling. A STOP that fans out to many records cannot do all the work in one invocation.
- The cost of a false "yes" is a message to someone who asked us to stop; the cost of a false "no" is a retry.

## What I did

**Suppression by phone number.** The opt-out lives on a suppression list keyed by the number, not on a record. All campaign and one-to-one SMS checks the list. STOP adds the number and START removes it, so texting resumes only when the person asks for it.

**STOP fan-out in bounded slices.** Doing the whole fan-out inside the webhook handler does not work: with many records on one number it would hit the time ceiling and leave the work half done. The per-record updates run in bounded slices that each fit inside the handler ceiling, so the work is finished across runs instead of in one.

**A failed lookup refuses the create.** When a new record is created, the code checks the suppression list. If that lookup errors, the create errors too. The alternative is to create the record and mark it "unknown", which I did not do: an unknown state is one bug away from being treated as contactable. Refusing the create is noisy, and noise is the point.

**Three-tier eligibility.** The model separates overall exclusion of a person from eligibility per channel. Overall exclusion removes the person from everything. Per-channel eligibility says whether SMS or email may be used. Declining marketing SMS changes the SMS answer and leaves email alone.

**A dry-run-by-default backfill.** Existing opt-outs needed to enter the model. The migration is dry-run by default, additive (it only adds suppression entries, never removes anything) and safe to repeat. Running it for real requires an explicit confirm flag. A dry run reports what it would add, so it can be reviewed before anyone confirms.

**Contactability in the UI.** The interface shows whether a person can be reached and on which channel, so a customer does not have to guess why a message did not go out.

## Result

The consent work shipped end to end: the suppression list, the STOP and START handling, the fan-out, the three-tier model, the backfill and the UI. An opt-out holds for every record on the number, and SMS and email eligibility are decided separately. The behavior I can state and defend is that a failed check stops the action instead of allowing it.

## What I would do differently

I would write the "if the check fails, refuse" rule down as a test list before the first line of code, not discover each case while building. The cases are cheap to enumerate: lookup errors, a number with many records, START after STOP, a slice that fails halfway.

I would also add an alert on the fan-out falling behind. Bounded slices keep the handler safe, but they make "how long until every record is updated" a question that needs a number on a dashboard.

## My part

I worked on the design, the implementation and the backfill, including the failure rules. This is engineering practice, not legal advice; the legal reading of consent rules belongs to counsel.

A longer write-up of the failure rules is in [Fail closed: an SMS opt-out that never defaults to contactable](/blog/fail-closed-sms-opt-out/).
