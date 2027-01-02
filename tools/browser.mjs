// Shared by the browser tests. Set CHROME to use a browser that is already installed.
import { chromium } from 'playwright';
// Pages skip the first-time introduction. Pass { intro: true } to see it.
const seen = () => { try { const q = JSON.parse(localStorage.getItem('oathwardens') || '{}'); if (!q.seen) localStorage.setItem('oathwardens', JSON.stringify({ ...q, seen: true })); } catch {} };
export async function launch({ intro } = {}) {
  const b = await start(); if (intro) return b;
  const page = b.newPage.bind(b), context = b.newContext.bind(b);
  b.newPage = async (o) => { const p = await page(o); await p.addInitScript(seen); return p; }; b.newContext = async (o) => { const c = await context(o); await c.addInitScript(seen); return c; };
  return b;
}
const start = () => chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
