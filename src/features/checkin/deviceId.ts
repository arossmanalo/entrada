const KEY = 'entrada:device';

/** Stands in for storage the browser blocks, for as long as the page stays open. */
let unsavedId: string | null = null;

function randomId(): string {
  // randomUUID is missing on older phones.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * A random id this browser keeps, so the server can hold each phone to one guest per event.
 * It says nothing about the phone or its owner. A private tab or cleared browser data
 * starts a new one.
 */
export function deviceId(): string {
  try {
    const saved = localStorage.getItem(KEY);
    // The server refuses any other shape, so a damaged value is replaced.
    if (saved && /^[0-9a-f]{32}$/.test(saved)) return saved;
    const created = unsavedId ?? randomId();
    localStorage.setItem(KEY, created);
    return created;
  } catch {
    // Private browsing can block storage.
    unsavedId ??= randomId();
    return unsavedId;
  }
}
