import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const lang = z.enum(['en', 'es']);

/** A step in a simple left-to-right flow diagram rendered by <Flow />. */
const flowStep = z.object({ label: z.string().max(48), note: z.string().max(110).optional() });

const projects = defineCollection({
  loader: glob({ base: './src/content/projects', pattern: '**/*.{md,mdx}' }),
  schema: z.object({
    title: z.string().max(80),
    /** Shorter <title> for search results when title + suffix would pass 60 characters. */
    seoTitle: z.string().max(48).optional(),
    description: z.string().max(160),
    lang,
    translationKey: z.string(),
    kind: z.enum(['work', 'personal']),
    /** Generic descriptor, never a company name (e.g. "US B2B SaaS"). */
    context: z.string().max(60),
    role: z.string().max(80),
    period: z.string().max(40),
    stack: z.array(z.string()).max(10),
    outcome: z.string().max(170),
    readouts: z
      .array(z.object({ value: z.string().max(20), label: z.string().max(85), selfReported: z.boolean().default(false) }))
      .max(3)
      .default([]),
    flow: z.object({ caption: z.string().max(140), steps: z.array(flowStep).min(2).max(6) }).optional(),
    liveUrl: z.url().optional(),
    repoUrl: z.url().optional(),
    order: z.number().default(100),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

const posts = defineCollection({
  loader: glob({ base: './src/content/posts', pattern: '**/*.{md,mdx}' }),
  schema: z.object({
    title: z.string().max(80),
    seoTitle: z.string().max(48).optional(),
    description: z.string().max(160),
    lang,
    translationKey: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    tags: z.array(z.string()).max(5).default([]),
    caseStudy: reference('projects').optional(),
    draft: z.boolean().default(false),
  }),
});

const experience = defineCollection({
  loader: glob({ base: './src/content/experience', pattern: '**/*.md' }),
  schema: z.object({
    lang,
    translationKey: z.string(),
    /** Generic descriptor, never a company name. */
    org: z.string().max(60),
    title: z.string().max(60),
    location: z.string().max(60),
    start: z.string().regex(/^\d{4}-\d{2}$/),
    end: z.string().regex(/^\d{4}-\d{2}$/).optional(),
    stack: z.array(z.string()).max(10),
    order: z.number(),
  }),
});

const pages = defineCollection({
  loader: glob({ base: './src/content/pages', pattern: '**/*.{md,mdx}' }),
  schema: z.object({
    title: z.string().max(70),
    seoTitle: z.string().max(48).optional(),
    description: z.string().max(160),
    lang,
    translationKey: z.string(),
    updated: z.coerce.date(),
  }),
});

export const collections = { projects, posts, experience, pages };
