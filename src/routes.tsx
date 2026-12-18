import { createBrowserRouter, Navigate } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { supabaseConfigured } from './api/supabase';
import { CenteredMessage } from './components/CenteredMessage';
import { AdminLayout } from './features/admin/AdminLayout';
import { SetupPage } from './features/admin/SetupPage';
import { RequireAdmin } from './features/auth/RequireAdmin';
import { SessionProvider } from './features/auth/session';
import { SignInPage } from './features/auth/SignInPage';
import { DetailsTab } from './features/events/DetailsTab';
import { EventLayout } from './features/events/EventLayout';
import { EventsPage } from './features/events/EventsPage';
import { NewEventPage } from './features/events/NewEventPage';
import { ThemeTab } from './features/events/ThemeTab';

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
        ],
      },
    ],
  },
  { path: '*', element: <NotFound /> },
]);

export const routes = supabaseConfigured ? (
  <SessionProvider>
    <RouterProvider router={router} />
  </SessionProvider>
) : (
  <SetupPage />
);
