/** The main screens opened from this tab, by event. */
const opened = new Map<string, Window>();

export const mainScreenUrl = (eventId: string) => `/admin/e/${eventId}/screen`;
/** One tab for each event's main screen: a second one would play the raffle's sounds twice. */
export const mainScreenTab = (eventId: string) => `entrada-screen-${eventId}`;

/**
 * Opens the main screen, or goes to it if it is open. A browser only lets a page make sound that
 * was opened by a click from a page of the same site, so it must stay linked to this one: no
 * `noreferrer`. `again` loads an open one anew, which lets it play after it was blocked.
 */
export function openMainScreen(eventId: string, { again = false } = {}): boolean {
  const open = opened.get(eventId);
  if (open && !open.closed && !again) {
    open.focus();
    return true;
  }
  const next = window.open(mainScreenUrl(eventId), mainScreenTab(eventId));
  if (!next) return false;
  opened.set(eventId, next);
  next.focus();
  return true;
}
