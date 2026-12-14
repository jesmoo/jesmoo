---
title: "About Jesús Moo"
description: "Backend-leaning full-stack engineer in Guadalajara, Mexico. I find the production problem, root-cause it, fix it and fence it."
lang: en
translationKey: about
updated: 2026-12-13
---
I'm Jesús Moo (you will also see my name written Jesus Moo). I'm a backend-leaning full-stack engineer based in Guadalajara, Mexico, and I have been working in software since January 2021.

## Where I started

I started as a frontend developer. I cared about how an interface felt, and that led me to the questions underneath it: why a list takes fifteen seconds to load, why a filter says "0 results" when it actually timed out, why a job fails without anyone noticing. Over the years my work moved down the stack. Today I write mostly TypeScript and Node.js, with React where the product needs it, and I spend most of my time on data, performance and reliability.

## How I work

I follow four steps, in this order.

1. **Find the production problem.** I start from a symptom someone can observe, not from a backlog item.
2. **Root-cause it.** I want the actual reason, with evidence, before I touch code.
3. **Fix it.** The smallest change that removes the cause.
4. **Fence it.** An index, a guard, a validator or an alert, so the same problem cannot come back unnoticed.

For example, I took list queries on the largest accounts from about 15 s to 235 ms (a number I measured myself), and the fix included a guard so a filter that would scan too much fails visibly. I also like deleting old systems after a replacement ships: one pull request of mine removed tens of thousands of lines.

I take risky changes in stages: flags with a stated default, migrations that are dry-run by default, and a risk note on every summary.

## How I work with AI

I use coding agents every day, mainly Claude Code and the Codex CLI. My rule is simple: I specify, constrain, review and verify. A coding agent wrote part of the code, and I own the production decisions. I do not claim to have hand-written what an agent wrote, and I do not claim any multiplier on my output. What I can claim is the part that is mine: choosing what to build, writing the constraints, finding the problems and checking the result.

## Where and when

I'm in Guadalajara, on UTC-6 all year, so my day overlaps US business hours. I work remotely.

I speak Spanish natively and work in English at a professional level (B2–C1). I hold a B.Sc. in Computer Science from Universidad Tecmilenio (2025), which I finished while working full time.

## Contact

The only address I use for this site is hello@jesmoo.com. You can see my roles on the [experience page](/experience/).
