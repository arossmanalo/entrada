import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useAnchoredPopover } from './useAnchoredPopover';
import './Select.css';

export type SelectOption = {
  value: string;
  label: string;
  /** A second, quieter line under the label in the list. */
  hint?: string;
};

type Props = {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Names the control when no wrapping <label> does. */
  label?: string;
  className?: string;
};

const PAGE = 10;
const TYPEAHEAD_MS = 700;

/** Finds the option a typed name points at: one that starts with it, else one that contains it. */
function matchTyped(options: SelectOption[], typed: string, from: number): number {
  const query = typed.toLowerCase();
  const order = [...options.slice(from), ...options.slice(0, from)];
  const starts = order.find((option) => option.label.toLowerCase().startsWith(query));
  const found = starts ?? order.find((option) => option.label.toLowerCase().includes(query));
  return found ? options.indexOf(found) : -1;
}

/**
 * A dropdown in the note's own style, in place of the browser's. The list opens under the
 * button and works from the keyboard like a native select: arrows, Home and End, Page Up and
 * Down, typing a name, Enter to choose, Escape to close.
 */
export function Select({ value, options, onChange, disabled = false, label, className }: Props) {
  const listId = useId();
  const { anchorRef, panelRef, open, show, hide, anchorPointer } = useAnchoredPopover<
    HTMLButtonElement,
    HTMLDivElement
  >();
  const selectedIndex = options.findIndex((option) => option.value === value);
  const [active, setActive] = useState(Math.max(selectedIndex, 0));
  const typed = useRef({ text: '', at: 0 });
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, panelRef]);

  /** Each time the list opens it starts on the current choice. */
  function openList() {
    setActive(Math.max(selectedIndex, 0));
    show();
  }

  function choose(index: number) {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    hide();
  }

  /** The option a typed name points at, counting on from `current`; -1 when none matches. */
  function typeahead(key: string, current: number): number {
    const now = Date.now();
    const text = now - typed.current.at < TYPEAHEAD_MS ? typed.current.text + key : key;
    typed.current = { text, at: now };
    // A fresh letter looks past the current option, so pressing it again steps through matches.
    return matchTyped(options, text, text.length === 1 ? current + 1 : current);
  }

  const printable = (event: KeyboardEvent) =>
    event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const last = options.length - 1;
    const moves: Record<string, () => number> = {
      ArrowDown: () => Math.min(active + 1, last),
      ArrowUp: () => Math.max(active - 1, 0),
      Home: () => 0,
      End: () => last,
      PageDown: () => Math.min(active + PAGE, last),
      PageUp: () => Math.max(active - PAGE, 0),
    };
    const typing = Date.now() - typed.current.at < TYPEAHEAD_MS;

    // Read from the page, not state: keys pressed straight after opening arrive before the re-render.
    const isOpen = panelRef.current?.matches(':popover-open') ?? false;
    if (!isOpen) {
      if (event.key in moves || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openList();
      } else if (printable(event)) {
        // Like a native select, typing on the closed control changes the choice in place.
        const index = typeahead(event.key, selectedIndex);
        const typedOption = options[index];
        if (typedOption && typedOption.value !== value) onChange(typedOption.value);
      }
      return;
    }

    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      setActive(move());
    } else if (event.key === 'Enter' || (event.key === ' ' && !typing)) {
      event.preventDefault();
      choose(active);
    } else if (event.key === 'Tab') {
      hide();
    } else if (printable(event)) {
      event.preventDefault();
      const index = typeahead(event.key, active);
      if (index >= 0) setActive(index);
    }
  }

  const activeId = `${listId}-${active}`;

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        role="combobox"
        className={['select', 'select-button', className].filter(Boolean).join(' ')}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? activeId : undefined}
        disabled={disabled}
        onKeyDown={onKeyDown}
        // Space would otherwise click the button again as the key comes up.
        onKeyUp={(event) => {
          if (event.key === ' ') event.preventDefault();
        }}
        onPointerDown={() => {
          setActive(Math.max(selectedIndex, 0));
          anchorPointer.onPointerDown();
        }}
        onClick={anchorPointer.onClick}
      >
        <span className="select-button__value">{selected?.label ?? 'Choose…'}</span>
        <ChevronDown className="select-button__chevron" size={18} aria-hidden="true" />
      </button>
      <div
        ref={panelRef}
        id={listId}
        popover="auto"
        role="listbox"
        className="select-menu"
        // Inside a <label>, a click would otherwise be passed on to the button and reopen the list.
        onClick={(event) => event.preventDefault()}
      >
        {options.map((option, index) => (
          <div
            key={option.value}
            id={`${listId}-${index}`}
            data-index={index}
            role="option"
            aria-selected={index === selectedIndex}
            className={`select-menu__option${index === active ? ' select-menu__option--active' : ''}`}
            // Keeps focus on the button so the keyboard keeps working after a click.
            onPointerDown={(event) => event.preventDefault()}
            onPointerMove={() => setActive(index)}
            onClick={() => choose(index)}
          >
            <span className="select-menu__text">
              <span className="select-menu__label">{option.label}</span>
              {option.hint ? <span className="select-menu__hint">{option.hint}</span> : null}
            </span>
            {index === selectedIndex ? <Check className="select-menu__check" size={16} aria-hidden="true" /> : null}
          </div>
        ))}
      </div>
    </>
  );
}
