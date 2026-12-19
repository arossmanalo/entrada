/**
 * The venue QR opens the check-in page with the event's check-in code in the link; guests
 * can only check themselves in with it. Older databases have no code: the plain link.
 */
export function checkInUrl(origin: string, slug: string, code: string | null): string {
  const base = `${origin}/e/${slug}`;
  return code ? `${base}?k=${encodeURIComponent(code)}` : base;
}

/** The wall draws the venue QR too, so the host's wall link hands it the same code. */
export function wallPath(slug: string, code: string | null): string {
  const base = `/e/${slug}/wall`;
  return code ? `${base}?k=${encodeURIComponent(code)}` : base;
}
