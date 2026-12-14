---
title: "NeuroReel: a research harness that refuses to invent results"
seoTitle: "NeuroReel: a harness that invents no results"
description: "A local CLI and MCP server around a brain-encoding model, built so every output says what it is and nothing claims to predict performance."
lang: en
translationKey: neuroreel
kind: personal
context: "Research prototype"
role: "Designer and sole developer"
period: "Dec 2026"
stack: [Python, uv, PyTorch, MCP, import-linter, pytest, mypy, ruff]
order: 8
outcome: "Working CLI and MCP server with provenance on every prediction and a public, versioned checklist for scripts."
readouts:
  - { value: "35-38x real time", label: "video inference speed relative to real time, on one Apple-silicon laptop (36 GB)", selfReported: true }
  - { value: "22 findings", label: "first review round: 16 fixed, 2 partly, 4 deferred", selfReported: false }
  - { value: "6 of 6 defects", label: "found in the script analyzer review, all fixed", selfReported: false }
flow:
  caption: "One application layer behind two edges. Inference passes admission control first."
  steps:
    - { label: "CLI or MCP call", note: "Both edges call the same application services." }
    - { label: "Admission control", note: "Refuse if another app is capturing or free memory is low." }
    - { label: "Encoder port", note: "Real model by default; the mock must be asked for by name." }
    - { label: "Provenance record", note: "Input hash, model revision, device, versions, simulated flag." }
    - { label: "Small result", note: "File paths and statistics, never the raw matrix." }
---

## Context

NeuroReel is a noncommercial research prototype. It wraps TRIBE v2, a published brain-encoding model that predicts the average cortical response of a population to video, audio and text. The model code and weights are licensed CC BY-NC 4.0, so the project is research only and I never present it as a product. I built it in December 2026 as a standalone repository with a command-line tool and its own MCP server.

The question behind it is narrow: does a predicted cortical response add anything to predicting how short-form video performs? Nobody has shown that it does. The project exists to build the measurement harness and, if the answer is no, to record that.

## The problem

Tools that score content with "brain" labels are easy to build and hard to defend. The model outputs a vector of 20,484 values per second on a standard cortical surface. It is not a measurement of any person, and it carries no validated link to attention, emotion or retention. A tool that turns those numbers into an "engagement score" is inventing a meaning.

So the engineering problem was running a multi-gigabyte multimodal model on a laptop and building a tool where the wrong claim is hard to make by accident.

## Constraints

- Noncommercial license on the model, so no vendored weights and no commercial framing.
- One Apple-silicon machine with 36 GB of unified memory, shared with a real-time app on the same machine that also uses the GPU.
- Inference takes minutes for a short clip, so two callers must never load the model at once.
- No data about real people and no scraping.
- Any MCP client should be able to call it, with no API bill of its own.

## What I did

**Guardrails as code.** I wrote the scientific rules down as a decision record and then enforced them. Every prediction carries its provenance and a `simulated` flag. A failed real inference is an error, never a silent fallback to a mock. The mock encoder exists for UI work and tests, it is selected only in the composition root, and every edge prints that its output is simulated. Brain regions get anatomical labels only. A/B comparisons show differences, not a winner. Performance prediction stays disabled until a validation experiment has run, and its report, including a negative result, is committed.

**Ports and adapters in Python.** Ports are `typing.Protocol` classes, use cases are small services with one `execute`, and torch and the model are imported lazily inside one adapter. import-linter contracts fail the build if the domain imports infrastructure. The second edge (MCP) calls the same services as the first instead of copying them.

**Admission control.** Before loading the model the tool checks whether the other local app is capturing and whether free memory is above a floor, and it takes a machine-wide file lock. I preferred refusing over queueing because a queue would hide the cost from the caller.

**Making it run on the laptop.** The upstream runtime assumes CUDA, so I patched it for Apple's GPU and recorded each patch. Equivalence with upstream outputs is unverified, and I say so.

**A script and hook analyzer.** Separately from the model, I added a checker for video scripts. The calling assistant answers a set of questions about the script and quotes the script word for word. The tool rejects any quote that is not in the text, converts each quote into a time using a stated speech rate, and returns the share of applicable checks the script passes. The rubric is public and versioned, each check has an evidence grade, and no model runs inside the tool. Every surface says the percentage is checklist coverage, not a forecast.

## Result

The CLI and MCP server work. Real inference runs for audio, video and text, at roughly 35 to 38 times real time for video on the 36 GB machine, so a one-minute reel takes well over half an hour. Review rounds produced 22 findings on the first phase (16 fixed, 2 partly, 4 deferred), four nits on text mode and six defects in the script analyzer, all fixed.

What it has not done: validate anything. The dashboard, 3D brain and prediction model are planned, not built, and the project is not deployed. There is no engagement claim here and no data about real people.

## What I would do differently

I would key the prediction cache on the model revision from the start. Today it is not, so upgrading the model requires a manual forced recompute, which I documented instead of fixing. I would also verify the mapping from segment start to stimulus time with a known-onset stimulus before building anything on top of the timing.

## My part

I designed the architecture, the guardrails and the rubric, and I made the decisions about licensing, admission and what the tool refuses to say. A coding agent wrote part of the code under my specifications. I specified the units, constrained them with tests and import contracts, reviewed the output and ran the checks myself. I own the decisions.

The related post is [What a brain-encoding model cannot tell you](/blog/what-a-brain-encoding-model-cannot-tell-you/).
