/** Single source for identity, contact and links. */
export const SITE = {
  url: 'https://jesmoo.com',
  name: 'Jesús Moo',
  nameAscii: 'Jesus Moo',
  handle: 'jesmoo',
  email: 'hello@jesmoo.com',
  city: 'Guadalajara',
  region: 'Jalisco',
  country: 'MX',
  /** Mexico has no DST since Oct 2022: UTC-6 all year. */
  utcOffset: '-06:00',
  cvPath: { en: '/cv/jesus-moo-cv-en.pdf', es: '/cv/jesus-moo-cv-es.pdf' },
  repo: 'https://github.com/jesmoo/jesmoo',
  /** Shows the "open to new roles" line on the home and contact pages. */
  openToWork: true,
  /** Cloudflare Web Analytics beacon token (public by design; it ships in every page). */
  analyticsToken: '010c2a8ffe4444acbfc51c582b92c5da',
  education: { school: 'Universidad Tecmilenio', year: 2025 },
} as const;

export const SOCIAL = [
  { id: 'github', label: 'GitHub', href: 'https://github.com/jesmoo' },
  { id: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/jesmoo' },
  { id: 'x', label: 'X', href: 'https://x.com/jesmoo' },
  { id: 'devto', label: 'DEV', href: 'https://dev.to/jesmoo' },
] as const;
