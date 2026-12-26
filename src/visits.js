// Counts visits to the website with Vercel Web Analytics: page views only, nothing from the plan. Only at
// the real address, so never in the Mac app (which shows this same page), a preview or a copy run elsewhere.
export const counted = location.hostname === 'homeplanner.aaronfisher.net';

export function countVisit() {
  if (!counted) return;
  const s = document.createElement('script');
  s.defer = true;
  s.src = '/_vercel/insights/script.js'; // served by Vercel once Web Analytics is on for the project
  document.head.append(s);
}
