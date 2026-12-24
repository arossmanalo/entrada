import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A fresh copy of the module, as after a page reload. */
async function reloadPage() {
  vi.resetModules();
  return (await import('./deviceId')).deviceId;
}

function storageWith(saved: Map<string, string>) {
  return {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  };
}

describe('deviceId', () => {
  const saved = new Map<string, string>();

  beforeEach(() => {
    saved.clear();
    vi.stubGlobal('localStorage', storageWith(saved));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the same id after a reload, in the shape the server accepts', async () => {
    const first = (await reloadPage())();
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect((await reloadPage())()).toBe(first);
  });

  it('gives another browser another id', async () => {
    const first = (await reloadPage())();
    vi.stubGlobal('localStorage', storageWith(new Map()));
    expect((await reloadPage())()).not.toBe(first);
  });

  it('replaces a damaged id', async () => {
    saved.set('entrada:device', 'not an id');
    const id = (await reloadPage())();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(saved.get('entrada:device')).toBe(id);
  });

  it('keeps one id while the page is open when storage is blocked', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    const deviceId = await reloadPage();
    const first = deviceId();
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(deviceId()).toBe(first);
  });
});
