---
title: "What a brain-encoding model cannot tell you about your video"
seoTitle: "What a brain model cannot tell about your video"
description: "A brain-encoding model predicts a population-average cortical response. It does not predict attention, emotion or views. How I built a tool around that limit."
lang: en
translationKey: what-a-brain-encoding-model-cannot-tell-you
pubDate: 2026-12-13
tags: [machine-learning, research, python, guardrails]
caseStudy: en/neuroreel
---

A brain-encoding model such as TRIBE v2 predicts the average cortical response of a population to a stimulus. It does not tell you what a viewer feels, whether they pay attention, or how many will watch to the end. I built a local research tool around the model, and most of the work went into making that limit impossible to forget.

## What the model outputs

Given a video, audio or text, TRIBE v2 returns a matrix with one row per second and 20,484 columns. The columns are vertices on a standard cortical surface. Each value is a predicted fMRI signal for an average subject. That is all of it.

Three things follow from that description.

- It is a prediction, not a measurement. Nobody's brain was scanned while watching your clip.
- It is an average. There are no individual differences and no audience model.
- The time resolution is about one second, and the signal is slow by nature, so the model folds a hemodynamic delay into its output. I have not yet verified the exact mapping from a segment's start to the stimulus time with a known-onset stimulus. It is listed as a limitation in the repository.

## What it cannot tell you

The tempting step is to average some vertices, name the result "attention" or "engagement" and put a number on a dashboard. The model is not an attention, engagement or emotion model, and no region of the output carries a psychological meaning in my tool.

So, specifically, the output cannot tell you:

- whether a hook works,
- whether people will keep watching,
- whether one cut is better than another,
- anything about a particular person.

Whether predicted responses add anything to predicting video performance is a research question. My project exists to test it, and it may find nothing. A negative result is an acceptable outcome, and the repository has a place for it.

## How I made the limit part of the tool

Documentation gets ignored, so I turned the rules into behavior.

**Every artifact says what it is.** Each prediction is saved with a record of its provenance. A simplified version:

```json
{
  "stimulus_sha256": "…",
  "model_revision": "…",
  "modalities": ["audio", "video"],
  "device": "mps",
  "simulated": false
}
```

The `simulated` flag is not optional. A mock encoder exists so I can build UI and tests without waiting for a 35-minute inference, and it always writes `simulated: true`. Every command-line and MCP response repeats that.

**A failure is an error.** If real inference fails, the tool fails. It never falls back to the mock and returns something plausible. In a research tool, a silent fallback is the most dangerous bug: it produces a number that looks like a result.

**Features that would invite the wrong reading are off.** There are no psychological labels on regions. A/B comparisons show differences and declare no winner. Performance prediction stays disabled until a validation experiment has run, and its report is committed whether or not it is flattering.

**The license is stated.** The model's code and weights are CC BY-NC 4.0, so noncommercial research only. I do not vendor the weights, and I do not describe the tool as a product.

## The script checker, and why it is a different thing

Separately from the model, the tool can check a video script. The calling assistant answers a list of questions about the script, quoting it word for word. The tool refuses any quote that is not in the text, times each quote from a stated speech rate, and returns a percentage.

That percentage is checklist coverage: checks passed over checks that apply. It is not a forecast. The tool says so on every surface, because a number with a percent sign invites people to read it as a probability. The rubric is public and versioned, each check carries a grade for how good its evidence is, and no model runs inside the tool. The model-based prediction takes no part in it.

```txt
checks that apply: 12
passed: 9
coverage: 75%   # coverage of a checklist, not a forecast of views
```

The example is illustrative, not output from a real script.

## What I would do differently

I would write the validation experiment's analysis plan before any of the harness. I built the tool first and the experiment second. The cache is still not keyed on the model revision, which means a model upgrade needs a manual forced recompute. I documented that instead of fixing it.

I would also treat the script checker as a separate project earlier. It shares a repository and an edge with the model code, and the two have different honesty problems. The checker is judged by a human reviewer's quotes. The model is judged by whether its output predicts anything. Putting them under one name makes it easier for a reader to blur them.

The full write-up of the architecture, the admission control and the review rounds is in the case study: [NeuroReel](/work/neuroreel/).
