/**
 * The phone keeps the guest's ticket (from opening their ticket link, or registering on the
 * spot) so scanning the venue QR checks them in without typing, and they can reopen it.
 */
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

export function forgetTicket(slug: string): void {
  try {
    localStorage.removeItem(key(slug));
  } catch {
    // No storage means nothing was remembered to forget.
  }
}
