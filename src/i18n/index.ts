import en from './en';
import es from './es';

export const LANGS = ['en', 'es'] as const;
export type Lang = (typeof LANGS)[number];

const dicts = { en, es } as const;

export const t = (lang: Lang) => dicts[lang];

/** Prefix a site path with the locale ("/work/" → "/es/work/"). Paths start and end with "/". */
export const localize = (lang: Lang, path: string) => (lang === 'en' ? path : `/es${path}`);

/** The same page in the other language ("/es/work/x/" ↔ "/work/x/"). */
export const pairedPath = (lang: Lang, path: string) =>
  lang === 'es' ? path.replace(/^\/es(?=\/)/, '') || '/' : `/es${path}`;

/** Entry ids look like "en/slug": strip the language folder. */
export const slugOf = (id: string) => id.replace(/^(en|es)\//, '');

export const formatDate = (lang: Lang, date: Date, style: 'long' | 'short' = 'long') =>
  new Intl.DateTimeFormat(t(lang).dateLocale, {
    year: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);

export const formatMonth = (lang: Lang, ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat(t(lang).dateLocale, { year: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
};

/** Rough reading time at 220 words per minute. */
export const readingMinutes = (body = '') => Math.max(1, Math.round(body.split(/\s+/).filter(Boolean).length / 220));
