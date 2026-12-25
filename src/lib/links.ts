/** A link as typed ("amazon.com/x"), made openable: without https:// the browser looks for it inside the app. */
export function webLink(link: string): string {
  const s = link.trim();
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s.replace(/^\/+/, '')}`;
}
