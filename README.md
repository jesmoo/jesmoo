# Jesús Moo

Senior full-stack engineer who leans backend, based in Guadalajara, Mexico (UTC−6). I find what breaks at scale, fix the root cause, and fence it with an index, a guard, a validator or an alert so it stays fixed.

- **Site, case studies and writing:** [jesmoo.com](https://jesmoo.com) · [en español](https://jesmoo.com/es/)
- **CV:** [English (PDF)](https://jesmoo.com/cv/jesus-moo-cv-en.pdf) · [Español (PDF)](https://jesmoo.com/cv/jesus-moo-cv-es.pdf)
- **Contact:** [hello@jesmoo.com](mailto:hello@jesmoo.com) · [LinkedIn](https://www.linkedin.com/in/jesmoo)

TypeScript · Node.js · React · MongoDB · PostgreSQL · Kafka · Cloudflare Workers

---

## About this repository

This repository is also the source of [jesmoo.com](https://jesmoo.com).

- **Astro 7**, fully static, bilingual (English at `/`, Spanish at `/es/`). Content lives in typed collections under `src/content/` (case studies, posts, experience, pages).
- **Cloudflare Workers static assets**: no server code. `public/_headers` sets the security and cache headers; Astro emits a hashed CSP `<meta>` for scripts and styles.
- **No third-party scripts** besides Cloudflare Web Analytics. Social cards are rendered at build time with Satori.

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # astro check + build + post-build gate (scripts/check-dist.mjs)
npm run deploy     # build, then wrangler deploy
```

`scripts/make-cv.sh` renders the CV PDFs from `/cv/print/`, and `scripts/make-icons.mjs` regenerates the favicons.

## License

Code is MIT (see `LICENSE`). Text and images are © Jesús Moo, licensed CC BY 4.0. Fonts are under the SIL Open Font License.
