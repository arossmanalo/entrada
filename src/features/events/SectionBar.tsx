import { useRef } from 'react';
import { Link } from 'react-router';
import { LayoutGrid } from 'lucide-react';
import { SlideMark } from '../../components/SlideMark';
import { useActiveInView } from '../../hooks/useActiveInView';
import { NAV_GROUPS, zoneOf } from './eventSections';
import './SectionBar.css';

/**
 * The event's sections under its head: the overview and the four zones in one row, then the
 * pages of the zone you are in as tabs beneath. The overview has no tabs of its own.
 */
export function SectionBar({ activeTab }: { activeTab: string }) {
  const zone = zoneOf(activeTab);
  const group = NAV_GROUPS.find((candidate) => candidate.zone === zone) ?? null;
  const zonesRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  useActiveInView(zonesRef, '[aria-current]', zone ?? 'overview');
  useActiveInView(tabsRef, '[aria-current]', activeTab);

  return (
    <nav className="sections" aria-label="Event sections">
      <div ref={zonesRef} className="sections__zones">
        <SlideMark className="sections__mark" selector="[aria-current]" activeKey={zone ?? 'overview'} />
        <Link className="sections__zone" to="" aria-current={zone === null ? 'page' : undefined}>
          <LayoutGrid size={16} aria-hidden="true" />
          Overview
        </Link>
        {NAV_GROUPS.map((candidate) => {
          const first = candidate.tabs[0];
          if (!first) return null;
          const on = candidate.zone === zone;
          return (
            <Link
              key={candidate.zone}
              className="sections__zone"
              to={first.to}
              aria-current={on ? 'true' : undefined}
            >
              <candidate.icon size={16} aria-hidden="true" />
              {candidate.label}
            </Link>
          );
        })}
      </div>
      {group ? (
        <div ref={tabsRef} className="sections__tabs">
          {group.tabs.map((tab) => {
            const on = tab.to === activeTab;
            return (
              <Link
                key={tab.to}
                className={on ? 'sections__tab sections__tab--on' : 'sections__tab'}
                to={tab.to}
                aria-current={on ? 'page' : undefined}
              >
                <tab.icon size={16} aria-hidden="true" />
                {tab.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </nav>
  );
}
