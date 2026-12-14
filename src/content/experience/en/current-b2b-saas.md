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
- Cut contains-filter list and count queries on the largest accounts from about 15 s to 235 ms, with identical result sets, then added a guard so a filter that would scan too much fails visibly instead of showing zero results.
- Reworked messaging consent: opt-outs stored by phone number, STOP applied to everyone sharing a number, and eligibility tracked per channel so declining SMS no longer removes someone from email.
- Removed a legacy engine in one reviewed pull request after its replacement shipped, leaving one read path to maintain.
- Built campaign attribution so customers can see which campaign produced a conversion, including through shortened SMS links and for campaigns sent before tracking existed.
- Improved the reliability of event-driven consumers and batch jobs, starting from production observability rather than the backlog.
