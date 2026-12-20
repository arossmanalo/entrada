import { useId, useState } from 'react';
import { Link } from 'react-router';
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { NAV_GROUPS, zoneOf, type Zone } from './eventSections';
import './EventNav.css';

/*
 * Branch geometry in px. ROW, PAD and INDENT must match --branch-row, --branch-pad and
 * --branch-indent in EventNav.css, which lay out the rows the lines point at.
 */
const ROW = 44;
const PAD = 6;
const INDENT = 36;
/** The trunk drops from the centre of the section's zone chip. */
const TRUNK = 9;
const RADIUS = 10;
const END_X = INDENT - 6;

const rowY = (k: number) => PAD + k * ROW + ROW / 2;
/** The curve from the trunk into row k, then straight across to it. */
const elbow = (k: number) => `A ${RADIUS} ${RADIUS} 0 0 0 ${TRUNK + RADIUS} ${rowY(k)} H ${END_X}`;
const branchPath = (k: number) => `M ${TRUNK} ${rowY(k) - RADIUS} ${elbow(k)}`;
/** The highlighted line runs from the top of the trunk all the way to the current row. */
const reachPath = (k: number) => `M ${TRUNK} 0 V ${rowY(k) - RADIUS} ${elbow(k)}`;
const reachLength = (k: number) => rowY(k) - RADIUS + (Math.PI * RADIUS) / 2 + (END_X - TRUNK - RADIUS);

type Props = {
  /** The path segment of the page being shown, '' for the event's details. */
  activeTab: string;
  eventName: string;
  serial: string | undefined;
  collapsed: boolean;
  onToggleCollapsed: () => void;
};

export function EventNav({ activeTab, eventName, serial, collapsed, onToggleCollapsed }: Props) {
  const idBase = useId();
  const activeZone: Zone = zoneOf(activeTab);
  const [open, setOpen] = useState<ReadonlySet<Zone>>(() => new Set([activeZone]));
  const [shownZone, setShownZone] = useState(activeZone);

  // Moving to a page in a folded section unfolds it, so the current page is never hidden.
  if (shownZone !== activeZone) {
    setShownZone(activeZone);
    setOpen((prev) => new Set(prev).add(activeZone));
  }

  function toggle(zone: Zone) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(zone)) next.delete(zone);
      else next.add(zone);
      return next;
    });
  }

  return (
    <nav className="event-nav" aria-label="Event sections">
      <p className="event-nav__event">
        {serial ? <span className="event-nav__serial">No. {serial}</span> : null}
        <span className="event-nav__text">{eventName}</span>
      </p>
      {NAV_GROUPS.map((group) => {
        const isOpen = open.has(group.zone);
        const bodyId = `${idBase}-${group.zone}`;
        const treeHeight = PAD * 2 + group.tabs.length * ROW;
        const last = group.tabs.length - 1;
        return (
          <div
            key={group.zone}
            className="event-nav__section"
            data-zone={group.zone}
            data-open={isOpen ? '' : undefined}
            data-current={group.zone === activeZone ? '' : undefined}
          >
            <button
              type="button"
              className="event-nav__head"
              aria-expanded={isOpen}
              aria-controls={bodyId}
              onClick={() => toggle(group.zone)}
            >
              <span className="event-nav__chip" aria-hidden="true" />
              <span className="event-nav__title">{group.label}</span>
              <ChevronDown className="event-nav__chevron" size={16} aria-hidden="true" />
            </button>
            <div className="event-nav__body" id={bodyId}>
              <div className="event-nav__fold">
                <div className="event-nav__tree">
                  <svg
                    className="event-nav__lines"
                    width={INDENT}
                    height={treeHeight}
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path className="event-nav__base" d={`M ${TRUNK} 0 V ${rowY(last) - RADIUS}`} />
                    {group.tabs.map((tab, k) => (
                      <path key={tab.label} className="event-nav__base" d={branchPath(k)} />
                    ))}
                    {group.tabs.map((tab, k) => (
                      <path
                        key={tab.label}
                        className="event-nav__reach"
                        d={reachPath(k)}
                        strokeDasharray={reachLength(k)}
                        strokeDashoffset={tab.to === activeTab ? 0 : reachLength(k)}
                      />
                    ))}
                  </svg>
                  {group.tabs.map((tab) => {
                    const on = tab.to === activeTab;
                    return (
                      <Link
                        key={tab.label}
                        to={tab.to}
                        className={`event-nav__tab${on ? ' event-nav__tab--on' : ''}`}
                        aria-current={on ? 'page' : undefined}
                        title={collapsed ? tab.label : undefined}
                      >
                        <tab.icon size={18} aria-hidden="true" />
                        <span className="event-nav__text">{tab.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        className="event-nav__toggle"
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        title={collapsed ? 'Show section names' : 'Hide section names'}
      >
        {collapsed ? (
          <PanelLeftOpen size={18} aria-hidden="true" />
        ) : (
          <PanelLeftClose size={18} aria-hidden="true" />
        )}
        <span className="event-nav__text">{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
      </button>
    </nav>
  );
}
