---
lang: en
translationKey: current-b2b-saas
org: "US B2B SaaS"
title: "Senior Software Engineer"
location: "Remote"
start: "2025-04"
stack: [TypeScript, Node.js, React, MongoDB, Kafka]
order: 1
---
- Cut list and count queries on the largest accounts (hundreds of thousands of records) from about 15 s to 235 ms, with identical result sets (my own measurement), then added a guard so a filter that would scan too much fails visibly instead of showing zero results.
- Reworked messaging consent: opt-outs stored by phone number, STOP applied to everyone sharing a number, and eligibility tracked per channel so declining SMS no longer removes someone from email.
- Removed a legacy matching engine after its replacement shipped: one pull request deleted tens of thousands of lines across 200+ files, and an alert now fires on sustained fallback.
- Built campaign attribution so customers can see which campaign produced a conversion, including through shortened SMS links and for campaigns sent before tracking existed.
- Found and fixed reliability bugs in Kafka and SQS consumers and in batch jobs, starting from production observability rather than the backlog.
- Work with a coding agent: I specify, constrain, review and verify; the agent wrote part of the code and I own the production decisions. Over about six months: 200+ merged PRs and 350+ closed tickets (counted).
