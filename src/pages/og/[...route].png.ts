import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import { renderCard } from '../../lib/og';
import { LANGS, slugOf, t } from '../../i18n';

type Card = { title: string; kicker: string; subtitle?: string };

export const getStaticPaths = (async () => {
  const paths: { params: { route: string }; props: Card }[] = [];
  for (const lang of LANGS) {
    const d = t(lang);
    const kicker = {
      work: d.nav.work,
      blog: d.nav.writing,
      page: lang === 'en' ? 'Personal site' : 'Sitio personal',
    };
    const add = (route: string, card: Card) => paths.push({ params: { route: `${lang}/${route}` }, props: card });

    add('default', { title: d.home.h1, kicker: kicker.page, subtitle: d.meta.homeTitle.replace('Jesús Moo · ', '') });
    add('work', { title: d.work.title, kicker: kicker.work, subtitle: d.work.description });
    add('blog', { title: d.blog.title, kicker: kicker.blog, subtitle: d.blog.description });
    add('experience', { title: d.experience.title, kicker: kicker.page, subtitle: d.experience.description });
    add('contact', { title: d.contact.title, kicker: kicker.page, subtitle: d.contact.description });
    add('cv', { title: d.cv.title, kicker: kicker.page, subtitle: d.cv.description });

    for (const page of await getCollection('pages', (e) => e.data.lang === lang)) {
      add(slugOf(page.id), { title: page.data.title, kicker: kicker.page, subtitle: page.data.description });
    }
    for (const p of await getCollection('projects', (e) => e.data.lang === lang && !e.data.draft)) {
      add(`work/${slugOf(p.id)}`, { title: p.data.title, kicker: kicker.work, subtitle: p.data.outcome });
    }
    for (const p of await getCollection('posts', (e) => e.data.lang === lang && !e.data.draft)) {
      add(`blog/${slugOf(p.id)}`, { title: p.data.title, kicker: kicker.blog, subtitle: p.data.description });
    }
  }
  return paths;
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const png = await renderCard(props as Card);
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
