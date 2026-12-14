import type { APIRoute } from 'astro';
import { getPosts, getProjects } from '../lib/content';
import { slugOf, t } from '../i18n';
import { SITE } from '../site';

/** A plain-text map of the site for AI assistants (llmstxt.org format), generated from the content. */
export const GET: APIRoute = async () => {
  const d = t('en');
  const projects = await getProjects('en');
  const posts = await getPosts('en');
  const link = (title: string, path: string, note: string) => `- [${title}](${SITE.url}${path}): ${note}`;
  const body = [
    `# ${SITE.name}`,
    '',
    `> ${d.meta.homeDescription}`,
    '',
    `${d.home.h1} Based in ${SITE.city}, Mexico (UTC−6), remote. Contact: ${SITE.email}. Company names are omitted on purpose.`,
    '',
    '## Profile',
    link('About', '/about/', 'background, how he works, languages, education'),
    link('Experience', '/experience/', 'roles since 2021, with descriptors instead of company names'),
    link('CV (PDF)', SITE.cvPath.en, 'one-page CV in English'),
    link('Contact', '/contact/', 'email and profiles'),
    '',
    '## Case studies',
    ...projects.map((p) => link(p.data.title, `/work/${slugOf(p.id)}/`, p.data.outcome)),
    '',
    '## Writing',
    ...posts.map((p) => link(p.data.title, `/blog/${slugOf(p.id)}/`, p.data.description)),
    '',
    '## Optional',
    link('Sitio en español', '/es/', 'the same site in Spanish'),
    link('RSS', '/rss.xml', 'feed of posts in English'),
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
