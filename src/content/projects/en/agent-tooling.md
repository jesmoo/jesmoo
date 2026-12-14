---
title: "Agent tooling: a delegation chain and a deliberation CLI"
seoTitle: "Agent tooling: delegation and deliberation"
description: "Two personal tools: an MCP server that routes spec-given code units to CLI providers without starving a real-time app, and a CLI that red-teams plans."
lang: en
translationKey: agent-tooling
kind: personal
context: "Personal tooling"
role: "Designer and maintainer; coding agents wrote part of the code"
period: "Sep-Dec 2026"
stack: [TypeScript, Node.js, MCP, llama.cpp, pnpm, Vitest]
outcome: "Batch delegation that refuses to touch a shared GPU while a real-time app needs it, and a CLI that makes models attack each other's plans."
readouts:
  - { value: "1.6 s vs 4.4 s", label: "time to first token under an 8K prefill, batch 512 vs 2048", selfReported: true }
  - { value: "235 unit tests", label: "in the delegation workspace, no network and no model, about 0.6 s", selfReported: false }
  - { value: "145 test files", label: "in the deliberation CLI, none of which calls a real model", selfReported: false }
flow:
  caption: "One delegated unit, from spec to a short report (simplified)."
  steps:
    - { label: "Spec", note: "Single file, every import, error codes, what not to add, a test list" }
    - { label: "Admission", note: "The local rung refuses while the real-time app is capturing" }
    - { label: "Provider chain", note: "One attempt per rung; a skippable refusal moves to the next" }
    - { label: "Checks", note: "tsc and eslint with the client repo's own config" }
    - { label: "Report", note: "At most 1000 characters, plus the exact git diff command" }
order: 6
---

## Context

Two tools I built for myself in autumn 2026, around one question: how do I use several AI models on one machine without losing control of cost, quality or the machine itself?

The first is a pnpm workspace with one local model server and an MCP server in front, so a coding session can hand a single-file, spec-given unit of work to a chain of CLI providers. The second is a deliberation CLI where several models plan, attack each other's plans, decide and audit, with every document stored on disk. The repositories are private, so this page covers decisions and measurements, not code.

## The problem

The delegation chain had three problems at once. A real-time app on the same Mac needs a first sentence from the same 17.7 GB local model in about half a second, and the server has no request priority: any other client prefilling parks that request for the whole prefill (about 10 s for 8K tokens, about 100 s for 32K, on this machine). My coding subscription's usage window is the scarce budget, so a delegated file only saves something if the result returned is small. And only official vendor CLIs: no API keys, no tricks with a subscription's login.

The deliberation CLI had a different problem. A single model answering a big decision sounds confident whether or not it is right. I wanted structured disagreement and a record I could audit.

## Constraints

- No API keys anywhere. Every model call goes through an official CLI under my own subscription.
- The real-time app's latency wins over any batch work. This is a correctness requirement, not an optimization.
- Tool results stay around 300 tokens. A file body never returns to the calling session.
- Delegate only single-file, spec-given, machine-checkable units. Everything else stays with the main session.

## What I did

**Admission control instead of tuning.** I first tried to make sharing safe by tuning the batch size. At batch 512, the real-time request's time to first token under a concurrent 8K prefill was 1.6 s at p50, against 4.4 s at batch 2048. Better, still far off. Even a second client that only decoded pushed the first-sentence p95 to 649-735 ms against a 600 ms budget. So I stopped tuning and made the batch work refuse. The real-time app writes a small status file with a heartbeat. The local rung of the chain refuses while it is fresh and active, and re-reads it every 2 s during a generation so it can abort. Cloud rungs are not gated: they never touch the GPU. A post covers the contract.

**A provider chain with one attempt per rung.** A refusal that is safe to skip (a quota, a provider error, a busy GPU) moves the unit to the next rung and is named in the report. If everything refuses, the main session writes the file itself. I rejected a proxy in front of the main client (it would reuse the subscription's login token) and a mid-session model swap (it leaves a chat, not an agent).

**Verification inside the tool.** The server writes the file, runs the type checker and linter with the client repo's own configs, and returns a short report that ends with the exact `git diff` command. A file written by another model never shows up in the editor's diff view, so nothing would otherwise prompt a review. The checks prove it compiles, not that it is right, so every delegable unit carries its test list.

**Deliberation as a pipeline.** Plans, a red team (every plan against every critic through three lenses: alignment, feasibility, assumptions), rebuttals, a decision, an audit by the models that did not decide, a revision only when an audit calls the decision unsound, and optionally an arbiter that writes one verdict. Models appear as advisor A, B, C, and a critic never sees who wrote the plan. Every step is a file on disk, so a run resumes and a stale step is detected when its inputs change. Calls are pure reasoning: tools off, no session kept, an empty working directory.

## Result

The delegation workspace has 235 unit tests that run without a network or a model. A chain that tries Codex first ran end to end from a live coding session, with the generated tests passing. The deliberation CLI has 145 test files and none spawns a real vendor CLI.

I have not measured whether delegation saves subscription tokens. That phase has a kill criterion (under 15% and the layer gets deleted) and has not started, so I claim no saving. One criterion also failed: the warm first-sentence p50 was 506 ms against a 500 ms target with the real-time app's production prompt. The fix belongs in that app's prompt, not in my runtime.

## What I would do differently

I built the delegation layer before measuring the saving it exists for. The token measurement should have run in parallel from week one. I would also have kept fewer provider rungs: two of the three ended up reachable only by explicit pin.

For the deliberation CLI I would check whether the arbiter's verdicts beat the primary decision. I believe they do because the audits read well, which is not evidence.

## My part

I chose the architecture, wrote the constraints, set the routing rules and kill criteria, and decided what not to build. I ran the measurements and read the diffs. Coding agents wrote part of the code under my specs and constraints; I reviewed it and I own the decisions in it. I did not hand-write all of it.
