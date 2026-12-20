import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  addDays,
  addMonths,
  formatClock,
  formatIsoDate,
  formatLongDate,
  formatMonthTitle,
  monthGrid,
  parseIsoDate,
  quarterHours,
  sameDate,
  weekday,
  type CalendarDate,
} from '../lib/calendar';
import { Select } from './Select';
import { useAnchoredPopover } from './useAnchoredPopover';
import './DateTimeField.css';

type Props = {
  label: string;
  /** A local date and time, `YYYY-MM-DDTHH:mm`, or '' when not set. */
  value: string;
  onChange: (value: string) => void;
};

/** Events mostly start in the evening, so a date picked before a time gets this one. */
const DEFAULT_TIME = '18:00';
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function today(): CalendarDate {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

/**
 * A date on a month calendar and a time from a quarter-hour list, in place of the browser's
 * date-time box. The calendar works from the keyboard: arrows move by day and week, Page Up
 * and Down by month, Home and End to the ends of the week.
 */
export function DateTimeField({ label, value, onChange }: Props) {
  const labelId = useId();
  const { anchorRef, panelRef, open, show, hide, anchorPointer } = useAnchoredPopover<
    HTMLButtonElement,
    HTMLDivElement
  >();
  const date = parseIsoDate(value);
  const time = date ? value.slice(11, 16) || DEFAULT_TIME : '';
  const [focused, setFocused] = useState<CalendarDate>(() => date ?? today());
  /** Set when the keyboard moves the day, so focus follows it once the grid re-renders. */
  const moveFocus = useRef(false);

  function prepare() {
    setFocused(date ?? today());
    moveFocus.current = true;
  }

  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    panelRef.current?.querySelector<HTMLButtonElement>('[data-focus]')?.focus();
  }, [open, focused, panelRef]);

  // Closing with Escape or a click elsewhere hands focus back to the field, not the page.
  useEffect(() => {
    if (open) return;
    if (panelRef.current?.contains(document.activeElement)) anchorRef.current?.focus();
  }, [open, panelRef, anchorRef]);

  function pick(day: CalendarDate) {
    onChange(`${formatIsoDate(day)}T${time || DEFAULT_TIME}`);
    hide();
    anchorRef.current?.focus();
  }

  function goTo(next: CalendarDate) {
    moveFocus.current = true;
    setFocused(next);
  }

  function onGridKey(event: KeyboardEvent<HTMLTableElement>) {
    const moves: Record<string, () => CalendarDate> = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      Home: () => addDays(focused, -weekday(focused)),
      End: () => addDays(focused, 6 - weekday(focused)),
      PageUp: () => addMonths(focused, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focused, event.shiftKey ? 12 : 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    goTo(move());
  }

  const times = quarterHours();
  if (time && !times.includes(time)) times.push(time);
  times.sort();
  const now = today();
  const weeks = monthGrid(focused.year, focused.month);

  return (
    <div className="field" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="field__label">
        {label}
      </span>
      <div className="date-time">
        <button
          ref={anchorRef}
          type="button"
          className="select select-button date-time__date"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`${label} date: ${date ? formatLongDate(date) : 'not set'}`}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              prepare();
              show();
            }
          }}
          onPointerDown={() => {
            prepare();
            anchorPointer.onPointerDown();
          }}
          onClick={() => {
            // A keyboard press of the button opens it too, without a pointer down first.
            if (!open) prepare();
            anchorPointer.onClick();
          }}
        >
          <span className="select-button__value">{date ? formatLongDate(date, 'short') : 'Pick a date'}</span>
          <CalendarDays className="select-button__chevron" size={18} aria-hidden="true" />
        </button>
        <Select
          className="date-time__time"
          label={`${label} time`}
          value={time}
          disabled={!date}
          onChange={(next) => {
            if (date) onChange(`${formatIsoDate(date)}T${next}`);
          }}
          options={
            date
              ? times.map((slot) => ({ value: slot, label: formatClock(slot) }))
              : [{ value: '', label: 'Time' }]
          }
        />
        {date ? (
          <button
            type="button"
            className="btn btn--quiet date-time__clear"
            aria-label={`Clear the ${label.toLowerCase()} date and time`}
            title="Clear"
            onClick={() => onChange('')}
          >
            <X size={18} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div ref={panelRef} popover="auto" role="dialog" aria-label={`${label}: choose a date`} className="date-menu">
        <div className="date-menu__head">
          <button
            type="button"
            className="date-menu__nav"
            aria-label="Previous month"
            onClick={() => setFocused(addMonths(focused, -1))}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <p className="date-menu__title" aria-live="polite">
            {formatMonthTitle(focused.year, focused.month)}
          </p>
          <button
            type="button"
            className="date-menu__nav"
            aria-label="Next month"
            onClick={() => setFocused(addMonths(focused, 1))}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
        <table className="date-menu__grid" role="grid" onKeyDown={onGridKey}>
          <thead>
            <tr>
              {WEEKDAYS.map((short, index) => (
                <th key={short} scope="col" abbr={WEEKDAY_NAMES[index]}>
                  {short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={formatIsoDate(week[0] ?? focused)}>
                {week.map((cell) => {
                  const isFocus = sameDate(cell, focused);
                  const isChosen = date !== null && sameDate(cell, date);
                  const classes = ['date-menu__day'];
                  if (!cell.inMonth) classes.push('date-menu__day--outside');
                  if (isChosen) classes.push('date-menu__day--chosen');
                  return (
                    <td key={formatIsoDate(cell)} role="gridcell" aria-selected={isChosen}>
                      <button
                        type="button"
                        className={classes.join(' ')}
                        tabIndex={isFocus ? 0 : -1}
                        data-focus={isFocus ? '' : undefined}
                        aria-label={formatLongDate(cell)}
                        aria-current={sameDate(cell, now) ? 'date' : undefined}
                        onClick={() => pick(cell)}
                      >
                        {cell.day}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="date-menu__foot">
          <button type="button" className="btn btn--small btn--quiet" onClick={() => goTo(now)}>
            Today
          </button>
        </div>
      </div>
    </div>
  );
}
