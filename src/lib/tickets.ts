const TOKEN_PATTERN = /^[0-9a-f]{32}$/;

export function ticketPath(slug: string, token: string): string {
  return `/e/${slug}/t/${token}`;
}

export function ticketUrl(origin: string, slug: string, token: string): string {
  return `${origin}${ticketPath(slug, token)}`;
}

/**
 * The ticket QR holds the guest's ticket URL (so a phone camera opens their ticket).
 * The door scanner only needs the token at the end of it; a bare token also works.
 */
export function parseTicketToken(scanned: string): string | null {
  const text = scanned.trim();
  if (TOKEN_PATTERN.test(text)) return text;
  const match = /\/t\/([0-9a-f]{32})(?:[/?#]|$)/.exec(text);
  return match?.[1] ?? null;
}
