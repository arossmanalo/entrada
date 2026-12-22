import {
  Armchair,
  BellRing,
  ChartColumn,
  ChartPie,
  ClipboardList,
  Download,
  Gift,
  Grid3x3,
  Image,
  Info,
  LayoutDashboard,
  Lightbulb,
  MessageCircleQuestionMark,
  Monitor,
  Palette,
  Settings,
  Ticket,
  Trophy,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export type NavTab = { to: string; label: string; icon: LucideIcon };

/** Grouped by what each section is for. */
export type Zone = 'setup' | 'guests' | 'activities' | 'results';

export type NavGroup = { label: string; zone: Zone; icon: LucideIcon; tabs: NavTab[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Set up',
    zone: 'setup',
    icon: Settings,
    tabs: [
      { to: 'details', label: 'Details', icon: Info },
      { to: 'theme', label: 'Theme', icon: Palette },
    ],
  },
  {
    label: 'Guests',
    zone: 'guests',
    icon: Users,
    tabs: [
      { to: 'guests', label: 'Guest list', icon: Users },
      { to: 'seating', label: 'Seating', icon: Armchair },
    ],
  },
  {
    label: 'Activities',
    zone: 'activities',
    icon: Ticket,
    tabs: [
      { to: 'main-screen', label: 'Main screen', icon: Monitor },
      { to: 'prizes', label: 'Raffle prizes', icon: Gift },
      { to: 'polls', label: 'Polls', icon: ChartColumn },
      { to: 'questions', label: 'Q&A', icon: MessageCircleQuestionMark },
      { to: 'quiz', label: 'Quiz', icon: Lightbulb },
      { to: 'trivia', label: 'Trivia', icon: BellRing },
      { to: 'awards', label: 'Awards', icon: Trophy },
      { to: 'bingo', label: 'Bingo', icon: Grid3x3 },
      { to: 'photos', label: 'Photos', icon: Image },
      { to: 'tools', label: 'Host tools', icon: Wrench },
    ],
  },
  {
    label: 'Results',
    zone: 'results',
    icon: ChartPie,
    tabs: [
      { to: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: 'survey', label: 'Survey', icon: ClipboardList },
      { to: 'export', label: 'Export', icon: Download },
    ],
  },
];

/** The zone a tab path belongs to; null for the event's overview, which stands above them. */
export function zoneOf(tabPath: string): Zone | null {
  return NAV_GROUPS.find((group) => group.tabs.some((tab) => tab.to === tabPath))?.zone ?? null;
}
