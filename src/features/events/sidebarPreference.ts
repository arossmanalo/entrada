/** Whether the admin folded the event sidebar down to icons, kept per browser. */
const KEY = 'entrada:sidebar-collapsed';

export function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    // Private browsing can block storage; the sidebar then starts open.
    return false;
  }
}

export function saveSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(KEY, collapsed ? '1' : '0');
  } catch {
    // Without storage the choice lasts until the page reloads, which is fine.
  }
}
