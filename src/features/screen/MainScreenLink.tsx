import type { MouseEvent, ReactNode } from 'react';
import { mainScreenTab, mainScreenUrl, openMainScreen } from './openMainScreen';

/** Opens the event's main screen in its own tab, allowed to play the raffle's sounds. */
export function MainScreenLink({
  eventId,
  className,
  children,
}: {
  eventId: string;
  className: string;
  children: ReactNode;
}) {
  function onClick(click: MouseEvent) {
    if (click.ctrlKey || click.metaKey || click.shiftKey) return;
    if (openMainScreen(eventId)) click.preventDefault();
  }
  return (
    <a className={className} href={mainScreenUrl(eventId)} target={mainScreenTab(eventId)} rel="opener" onClick={onClick}>
      {children}
    </a>
  );
}
