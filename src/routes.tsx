import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { supabaseConfigured } from './api/supabase';
import { CenteredMessage } from './components/CenteredMessage';
import { AdminLayout } from './features/admin/AdminLayout';
import { SetupPage } from './features/admin/SetupPage';
import { RequireAdmin } from './features/auth/RequireAdmin';
import { SessionProvider } from './features/auth/session';
import { SignInPage } from './features/auth/SignInPage';
import { CheckInPage } from './features/checkin/CheckInPage';
import { TicketPage } from './features/checkin/TicketPage';
import { DetailsTab } from './features/events/DetailsTab';
import { EventLayout } from './features/events/EventLayout';
import { EventsPage } from './features/events/EventsPage';
import { NewEventPage } from './features/events/NewEventPage';
import { ThemeTab } from './features/events/ThemeTab';
import { DashboardTab } from './features/dashboard/DashboardTab';
import { ExportTab } from './features/export/ExportTab';
import { GuestsTab } from './features/guests/GuestsTab';
import { PrizesTab } from './features/prizes/PrizesTab';
import { PollsTab } from './features/polls/PollsTab';
import { QuestionsTab } from './features/questions/QuestionsTab';
import { QuizzesTab } from './features/quiz/QuizzesTab';
import { BingoTab } from './features/bingo/BingoTab';
import { PhotosTab } from './features/photos/PhotosTab';
import { ReportPage } from './features/report/ReportPage';
import { SeatingTab } from './features/seating/SeatingTab';
import { SurveyTab } from './features/survey/SurveyTab';
import { ToolsTab } from './features/tools/ToolsTab';
import { HubPage } from './features/hub/HubPage';
import { WallPage } from './features/wall/WallPage';

const ScannerTab = lazy(() => import('./features/scanner/ScannerTab').then((m) => ({ default: m.ScannerTab })));
const EventQrPage = lazy(() =>
  import('./features/tickets/EventQrPage').then((m) => ({ default: m.EventQrPage })),
);
const StagePage = lazy(() => import('./features/raffle/StagePage').then((m) => ({ default: m.StagePage })));
const TicketSheetPage = lazy(() =>
  import('./features/tickets/TicketSheetPage').then((m) => ({ default: m.TicketSheetPage })),
);

function Loading({ children }: { children: ReactNode }) {
  return <Suspense fallback={<p className="muted">Loading…</p>}>{children}</Suspense>;
}

function NotFound() {
  return (
    <CenteredMessage title="Page not found">
      <p>Check the link. Event links look like /e/your-event.</p>
    </CenteredMessage>
  );
}

const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/admin" replace /> },
  { path: '/admin/sign-in', element: <SignInPage /> },
  {
    path: '/admin',
    element: (
      <RequireAdmin>
        <AdminLayout />
      </RequireAdmin>
    ),
    children: [
      { index: true, element: <EventsPage /> },
      { path: 'new', element: <NewEventPage /> },
      {
        path: 'e/:eventId',
        element: <EventLayout />,
        children: [
          { index: true, element: <DetailsTab /> },
          { path: 'theme', element: <ThemeTab /> },
          { path: 'guests', element: <GuestsTab /> },
          { path: 'prizes', element: <PrizesTab /> },
          { path: 'polls', element: <PollsTab kind="poll" /> },
          { path: 'awards', element: <PollsTab kind="award" /> },
          { path: 'questions', element: <QuestionsTab /> },
          { path: 'quiz', element: <QuizzesTab /> },
          { path: 'bingo', element: <BingoTab /> },
          { path: 'tools', element: <ToolsTab /> },
          { path: 'seating', element: <SeatingTab /> },
          { path: 'photos', element: <PhotosTab /> },
          { path: 'survey', element: <SurveyTab /> },
          { path: 'dashboard', element: <DashboardTab /> },
          { path: 'export', element: <ExportTab /> },
          {
            path: 'scanner',
            element: (
              <Loading>
                <ScannerTab />
              </Loading>
            ),
          },
        ],
      },
    ],
  },
  {
    path: '/admin/e/:eventId/tickets',
    element: (
      <RequireAdmin>
        <Loading>
          <TicketSheetPage />
        </Loading>
      </RequireAdmin>
    ),
  },
  {
    path: '/admin/e/:eventId/qr',
    element: (
      <RequireAdmin>
        <Loading>
          <EventQrPage />
        </Loading>
      </RequireAdmin>
    ),
  },
  {
    path: '/admin/e/:eventId/report',
    element: (
      <RequireAdmin>
        <Loading>
          <ReportPage />
        </Loading>
      </RequireAdmin>
    ),
  },
  {
    path: '/admin/e/:eventId/stage',
    element: (
      <RequireAdmin>
        <Loading>
          <StagePage />
        </Loading>
      </RequireAdmin>
    ),
  },
  { path: '/e/:slug', element: <CheckInPage /> },
  { path: '/e/:slug/t/:token', element: <TicketPage /> },
  { path: '/e/:slug/me', element: <HubPage /> },
  { path: '/e/:slug/wall', element: <WallPage /> },
  { path: '*', element: <NotFound /> },
]);

export const routes = supabaseConfigured ? (
  <SessionProvider>
    <RouterProvider router={router} />
  </SessionProvider>
) : (
  <SetupPage />
);
