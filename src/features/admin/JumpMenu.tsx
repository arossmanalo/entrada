import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';
import { CalendarDays, CornerDownLeft, LayoutGrid, Search, type LucideIcon } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { listEvents } from '../../api/events';
import type { EventRow } from '../../api/types';
import { Skeleton } from '../../components/Skeleton';
import { NAV_GROUPS } from '../events/eventSections';
import './JumpMenu.css';

type Item = { key: string; label: string; hint: string; icon: LucideIcon; to: string };

function sectionItems(event: EventRow): Item[] {
  const base = `/admin/e/${event.id}`;
  const overview: Item = { key: 'overview', label: 'Overview', hint: event.name, icon: LayoutGrid, to: base };
  return [
    overview,
    ...NAV_GROUPS.flatMap((group) =>
      group.tabs.map((tab) => ({
        key: `${group.zone}-${tab.to}`,
        label: tab.label,
        hint: group.label,
        icon: tab.icon,
        to: `${base}/${tab.to}`,
      })),
    ),
  ];
}

/** True for Ctrl+K, or Cmd+K on a Mac. */
function isJumpShortcut(event: globalThis.KeyboardEvent) {
  return event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey;
}

/**
 * "Jump to": a search box over every page of the event you are in and every event, opened from
 * the strip or with Ctrl+K. Arrow keys move through the matches and Enter opens one.
 */
export function JumpMenu({ eventId, triggerClassName }: { eventId: string | null; triggerClassName: string }) {
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = useCallback(() => {
    setQuery('');
    setActive(0);
    setError(null);
    dialogRef.current?.showModal();
    listEvents().then(setEvents, (loadError: unknown) =>
      setError(`Couldn’t load your events. ${errorMessage(loadError)}`),
    );
  }, []);

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (!isJumpShortcut(event)) return;
      event.preventDefault();
      if (dialogRef.current?.open) dialogRef.current.close();
      else open();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const items = useMemo(() => {
    const current = eventId ? (events ?? []).find((event) => event.id === eventId) : undefined;
    const all: Item[] = [
      ...(current ? sectionItems(current) : []),
      ...(events ?? []).map((event) => ({
        key: `event-${event.id}`,
        label: event.name,
        hint: 'Event',
        icon: CalendarDays,
        to: `/admin/e/${event.id}`,
      })),
    ];
    const needle = query.trim().toLowerCase();
    if (!needle) return all;
    return all.filter((item) => `${item.label} ${item.hint}`.toLowerCase().includes(needle));
  }, [eventId, events, query]);

  function go(item: Item | undefined) {
    if (!item) return;
    dialogRef.current?.close();
    navigate(item.to);
  }

  function onInputKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, items.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      go(items[active]);
    }
  }

  const activeIndex = Math.min(active, Math.max(items.length - 1, 0));

  // Arrowing past the bottom of the list scrolls the highlighted match into view.
  useEffect(() => {
    document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [listId, activeIndex]);

  return (
    <>
      <button className={triggerClassName} type="button" onClick={open} aria-keyshortcuts="Control+K">
        <Search size={20} aria-hidden="true" />
        <span className="strip__label">Jump to</span>
      </button>
      <dialog
        ref={dialogRef}
        className="jump"
        aria-label="Jump to a page"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="jump__field">
          <Search size={20} aria-hidden="true" />
          <input
            className="jump__input"
            type="search"
            placeholder="Jump to a page or event"
            aria-label="Jump to a page or event"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={items[activeIndex] ? `${listId}-${activeIndex}` : undefined}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKey}
          />
          <kbd className="jump__key">Esc</kbd>
        </div>
        <ul className="jump__list" id={listId} role="listbox" aria-label="Matches">
          {items.map((item, index) => (
            <li
              key={item.key}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              className="jump__item"
              onMouseMove={() => setActive(index)}
              onClick={() => go(item)}
            >
              <item.icon size={18} aria-hidden="true" />
              <span className="jump__label">{item.label}</span>
              <span className="jump__hint">{item.hint}</span>
              {index === activeIndex ? <CornerDownLeft className="jump__enter" size={16} aria-hidden="true" /> : null}
            </li>
          ))}
        </ul>
        {error ? (
          <p className="jump__empty" role="alert">
            {error}
          </p>
        ) : events === null ? (
          <div className="jump__empty">
            <Skeleton label="Loading your events…" />
          </div>
        ) : items.length === 0 ? (
          <p className="jump__empty">Nothing matches “{query.trim()}”.</p>
        ) : null}
      </dialog>
    </>
  );
}
