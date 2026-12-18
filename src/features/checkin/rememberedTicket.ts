/** The phone keeps the ticket of a guest who registered on the spot, so they can reopen it. */
function key(slug: string): string {
  return `entrada:ticket:${slug}`;
}

export function rememberTicket(slug: string, token: string): void {
  try {
    localStorage.setItem(key(slug), token);
  } catch {
    // Private browsing can block storage; the ticket link is still shown on screen.
  }
}

export function rememberedTicket(slug: string): string | null {
  try {
    return localStorage.getItem(key(slug));
  } catch {
    // Same as above: no storage means nothing remembered.
    return null;
  }
}
