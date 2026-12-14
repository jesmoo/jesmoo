import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getPosts } from '../lib/content';
import { localize, slugOf, t } from '../i18n';
import { SITE } from '../site';

export async function GET(context: APIContext) {
  const dict = t('en');
  const posts = await getPosts('en');
  return rss({
    title: `${SITE.name} · ${dict.blog.title}`,
    description: dict.blog.description,
    site: context.site ?? SITE.url,
    trailingSlash: true,
    customData: '<language>en</language>',
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.pubDate,
      link: localize('en', `/blog/${slugOf(post.id)}/`),
      categories: post.data.tags,
    })),
  });
}
