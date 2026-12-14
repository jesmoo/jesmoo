// Tells IndexNow engines (Bing, Yandex, Seznam, Naver) which URLs exist or changed.
// Run after a deploy: node scripts/indexnow.mjs   (reads the live sitemap)
const KEY = '34320f6f2b8c1f6c391d2431546b1d0a';
const HOST = 'jesmoo.com';
const sitemap = await (await fetch(`https://${HOST}/sitemap-0.xml`)).text();
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
});
console.log(`IndexNow: ${res.status} ${res.statusText} for ${urlList.length} URLs`);
if (!res.ok) process.exit(1);
