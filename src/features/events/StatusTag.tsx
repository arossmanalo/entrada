import type { EventStatus } from '../../api/types';

const LABELS: Record<EventStatus, { text: string; className: string }> = {
  draft: { text: 'Draft', className: 'tag' },
  open: { text: 'Check-in open', className: 'tag tag--ok' },
  closed: { text: 'Closed', className: 'tag tag--warn' },
};

export function StatusTag({ status }: { status: EventStatus }) {
  const label = LABELS[status];
  return <span className={label.className}>{label.text}</span>;
}
