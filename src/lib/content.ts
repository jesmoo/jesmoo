import { getCollection, type CollectionEntry } from 'astro:content';
import { slugOf, type Lang } from '../i18n';

const live = <T extends { data: { lang: Lang; draft?: boolean } }>(lang: Lang) => (e: T) =>
  e.data.lang === lang && (import.meta.env.DEV || !e.data.draft);

export async function getProjects(lang: Lang) {
  const all = await getCollection('projects', live(lang));
  return all.sort((a, b) => a.data.order - b.data.order);
}

/** Editorial order for posts published on the same day (launch batch): strongest first. */
const POST_PRIORITY = [
  'why-a-contains-filter-took-15-seconds',
  'fail-closed-sms-opt-out',
  'specify-constrain-review-verify',
  'deleting-the-old-engine-is-part-of-the-launch',
  'one-durable-object-per-group',
  'stage-an-index-change',
  'never-let-input-choose-query-operators',
  'attribution-that-survives-link-shortening',
  'gate-agent-deterministic-effect',
  'admission-control-for-a-shared-local-llm',
  'store-listing-as-code',
  'what-a-brain-encoding-model-cannot-tell-you',
];
const rank = (id: string) => {
  const i = POST_PRIORITY.indexOf(slugOf(id));
  return i === -1 ? POST_PRIORITY.length : i;
};

export async function getPosts(lang: Lang) {
  const all = await getCollection('posts', live(lang));
  return all.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf() || rank(a.id) - rank(b.id));
}

export async function getExperience(lang: Lang) {
  const all = await getCollection('experience', (e) => e.data.lang === lang);
  return all.sort((a, b) => a.data.order - b.data.order);
}

export async function getPage(lang: Lang, slug: string) {
  const all = await getCollection('pages', (e) => e.data.lang === lang && slugOf(e.id) === slug);
  return all[0];
}

/** True when an entry with the same translationKey exists in the other language. */
export async function hasTranslation(
  collection: 'projects' | 'posts' | 'pages',
  entry: CollectionEntry<'projects'> | CollectionEntry<'posts'> | CollectionEntry<'pages'>,
) {
  const other: Lang = entry.data.lang === 'en' ? 'es' : 'en';
  const all = await getCollection(collection, (e) => e.data.lang === other && e.data.translationKey === entry.data.translationKey);
  return all.length > 0;
}
