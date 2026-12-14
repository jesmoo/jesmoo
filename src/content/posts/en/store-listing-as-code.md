---
title: "Store listing and ASO checks as code in the repo"
description: "How I keep Egala's App Store and Play listing as plain files with a length-check script, privacy answers and generated screenshots."
lang: en
translationKey: store-listing-as-code
pubDate: 2026-12-13
tags: [aso, expo, tooling, localization]
caseStudy: en/egala
---

I keep Egala's store listing as plain text files in the repo, one file per field and per locale, with a script that fails when any field is over its limit. Apple counts the keyword field in bytes and every other field in characters, and the script encodes that difference so I do not discover it in a submission form.

This is the layout, the check, and what the repo does not do.

## Why files and not a console

The App Store Connect and Play Console forms are a bad place to keep copy. There is no diff, no review, and no record of why a keyword was swapped. The same text is also needed in several places: the app, the site and three store fields.

So the listing lives next to the code:

```txt
store/
  apple/es-MX/    name, subtitle, keywords, promotional_text, description
  apple/en-GB/    the same five files
  play/es-419/    title, short_description, full_description
  screenshots/    the images, in upload order
  privacy-answers.md
  check.mjs
```

`es-MX` also serves the rest of Latin America. `en-GB` exists because Apple's Mexican store reads the English (U.K.) listing too. Google Play uses `es-419`.

The app's name is not typed in each file. A `{{name}}` placeholder is replaced from one `brand.json`, so a rename is one edit, and the script accepts a trial name on the command line to test lengths before I commit to it.

## The check

The limits are the ones the stores publish: name 30, subtitle 30, keywords 100 bytes, promotional text 170, description 4000, and on Play a title of 30, a short description of 80 and a full description of 4000. A simplified version of the script:

```js
// Simplified from the repo's length check.
import { readFileSync } from "node:fs";

const chars = (text) => [...text].length;
const bytes = (text) => Buffer.byteLength(text);

const FIELDS = [
  ["apple/es-MX/subtitle.txt", 30, chars],
  ["apple/es-MX/keywords.txt", 100, bytes], // Apple counts these in bytes
  ["play/es-419/short_description.txt", 80, chars],
];

let failures = 0;
for (const [path, limit, measure] of FIELDS) {
  const size = measure(readFileSync(path, "utf8").trim().replaceAll("{{name}}", name));
  if (size > limit) failures += 1;
  console.log(`${size > limit ? "OVER" : "ok  "} ${size}/${limit} ${path}`);
}
process.exitCode = failures ? 1 : 0;
```

Counting bytes matters in Spanish. An accented letter is two bytes in UTF-8, so a keyword list that looks like 95 characters can be over 100.

Today the real run prints 98 of 100 for the Spanish keywords and 162 of 170 for the promotional text. The numbers move whenever I edit a field, and a failing run is the signal to cut.

## Decisions that are written down

Because the files are versioned, the reasoning sits in the commit history and the README next to them:

- **Never put another app's name in a store field.** Apple rejects it, so the keyword research cannot lean on competitor names.
- **A launch title and a later title.** The README says to launch with a plain title and move to the name plus a descriptor after the app has some ratings, because in the Mexican store a large part of the top results have very few ratings. That is my reading of what I saw, not a measured law.
- **Keyword swaps are commits.** One of them replaced the category name with "50 30 20" in the keywords and added "control de gastos" and "gastos compartidos" on Play. The commit message says what changed and the diff shows the exact words.

## Privacy answers as a file

The store asks what data the app collects. I keep `privacy-answers.md`: one row per thing that leaves the phone, with the answer for Apple's App Privacy form and the answer for Google's Data safety form side by side. The file says it must change together with the privacy notice on the site, since a feature that starts sending something new changes both.

Each row says what leaves the phone, when, and under which setting. Some leave only on an opt-in, such as the random install id under the usage-data setting, or the feedback reply address, which leaves only if the user types one.

## Screenshots from the real app

The screenshots are captured from the app running in the iOS Simulator with invented Spanish data, then given a caption band in the app's own colors. The README lists each file with the screen and the caption, in the order to upload.

There is one honest gap. The Play phone screenshots are not done, because this Mac has no Android emulator, and iOS captures must not stand in for Android ones. They will come from the closed-test build on a phone. The listing in the repo says so instead of hiding it.

## What this does not do

- It checks lengths only. It does not rank keywords, track positions or measure conversion.
- It runs when I run it. It is not yet a pre-commit or CI step.
- It does not catch a keyword that repeats a word already in the name or subtitle.

## What I would do differently

I would wire the check into CI from the first commit, because a check nobody is forced to run is a suggestion. I would add the duplicate-word check, since the name and subtitle are already indexed and a repeated word wastes bytes in a 100-byte field. And I would capture the Android screenshots earlier, on a real build, instead of leaving the last store asset for the end.

The app, the sync design and the rest of the repo are in the [Egala case study](/work/egala/).
