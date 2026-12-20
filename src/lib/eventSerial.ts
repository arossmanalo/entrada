/**
 * Each event's serial, "001" upward in the order the events were created, like notes off a
 * press. Deleting an event renumbers the ones after it.
 */
export function eventSerials(events: readonly { id: string; createdAt: string }[]): Map<string, string> {
  return new Map(
    [...events]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((event, index) => [event.id, String(index + 1).padStart(3, '0')]),
  );
}
