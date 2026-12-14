---
title: "Specify, constrain, review, verify: working with a coding agent"
description: "How I work with coding agents: a written spec, explicit constraints, a diff review and checks I define first, plus one bug that passed every automatic check."
lang: en
translationKey: specify-constrain-review-verify
pubDate: 2026-12-13
tags: [ai, workflow, testing, code-review]
caseStudy: en/agent-tooling
---

I work with coding agents in four steps: I write the spec, I write the constraints, I read the diff, and I run checks that I defined before the agent started. A coding agent wrote part of the code I ship, and I own the production decisions in it. I did not hand-write that code and I will not describe it as if I did.

I make no productivity claim here. I have not measured one, and I am skeptical of the ones I read.

## Specify

A spec is a contract for someone who cannot ask me questions. For a delegated unit in my own tooling it has the same parts every time:

```txt
Unit: one file, path given.
Imports: exactly these modules, nothing else.
Behavior: inputs, outputs, each error code and when it is raised.
Do not add: validation, logging, options or exports not listed here.
Tests (the agent must make these pass):
  1. ...
  2. ...
```

The "do not add" line exists because of a measured habit. I gave a local model a nine-line spec and it came back with two validations I never asked for. Agents fill silence with plausible extras. Each extra is surface I now have to review and maintain, so the spec says what to leave out.

The test list is part of the spec, not an afterthought. A unit that has no list of tests I can check is not a unit I delegate.

## Constrain

Constraints are the decisions I do not want the agent to make. In production work they have been the same few things:

- A new behavior ships behind a flag, and the default is disclosed in the summary.
- A data migration is dry-run by default, additive, and safe to run twice.
- A risky change gets a "Risk" line in the summary that says what could go wrong.
- A follow-up is written down as a ticket instead of being dropped.

In my own tooling the constraints are stricter and written where an agent reads them: no API keys, only official CLIs, no file body returned to the main session, a path policy that refuses secrets and system directories before any provider runs. These are in a rules file the agent loads at the start, and a lint rule enforces the dependency direction between layers, so a violation fails a check rather than relying on me noticing.

## Review

I read the diff. This sounds obvious, and my own tool had to be changed to make it true. When another model writes a file through a tool call, the file never appears in the editor's diff view, and nothing prompts me to look. So every report from the delegation tool ends with the exact `git diff` command for what it wrote. Review is a step the system hands me, not one I remember to take.

In production work the review has a second half. I run the change in a verification environment, not only read it. For anything that touches data I run the dry run against production and read the list of what it would change, record by record, before the real run.

## Verify

Type checks and linting prove that something compiles. They say nothing about whether it is right. Here is the example that taught me this, from my own tooling.

I asked a model to write a small greeting component. The spec was short and clear. The first run passed the type checker and the linter. It failed its tests. The code did this:

```ts
function greeting(name?: string) {
  return `Hello, ${name?.trim() ?? "there"}`;
}
```

With `name` set to a blank string, `trim()` returns an empty string, and `??` only replaces `null` and `undefined`. The output was "Hello, " with nothing after the comma. It is a plausible line that reads as correct, it compiles, and it is wrong in exactly the case a user will hit. Only the test that passed a blank name caught it. On the second run it was fixed and all three tests passed.

That is why the checks have different jobs:

| Check | What it proves |
|---|---|
| Type checker | the code compiles against the repo's types |
| Linter | the code follows the repo's rules |
| My test list | the code does what I asked in the cases I care about |
| My diff review | the code does not do things I did not ask for |

None of them replaces another. The tests are the judge, and I write the list before the agent writes the code.

I also keep a retry rule: one retry with the diagnostics quoted, then escalate to a stronger model or do it myself. On a spec this small, the local model passed on the first attempt about one run in three. That number is from three runs, so treat it as a smell, not a statistic.

## At work

The same loop applied to production work. I chose what to build, found the production problem, wrote the constraints, and then reviewed and verified what a background coding agent produced in a verification environment. I owned the follow-ups. The write-ups I attach to a change carry the flag default and the risk line, because the next person to read them may be me in six months.

## What I would do differently

I would write the test list before the spec, always. When I wrote the spec first, I tended to describe the code I imagined and the tests followed the code. When the tests come first, the spec describes behavior.

I would measure more. For the delegation tool I planned a two-week measurement of whether it saves tokens, with a threshold below which I delete it. That phase has not started, so today the honest answer to "does it save anything?" is that I do not know.

And I would stop reviewing every line with the same attention. A mapper with a test list deserves a skim and a green run. A change that touches money or permissions deserves a slow read and a dry run. Review effort should follow risk, and I am still calibrating it.

The tooling behind this is described in the case study [Agent tooling](/work/agent-tooling/).
