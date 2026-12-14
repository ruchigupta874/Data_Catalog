import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { AppShell, PageBody, Topbar } from './components/layout/AppShell';
import { EmptyState, LinkButton } from './components/ui';
import { useStore } from './store/store';
import { ROLE_HOME } from './domain/permissions';
import { Sources } from './pages/Sources';
import { Catalog } from './pages/Catalog';
import { DataProducts } from './pages/DataProducts';
import { Workspace } from './pages/workspace/Workspace';
import { Inbox } from './pages/Inbox';
import { Discover } from './pages/Discover';
import { Glossary } from './pages/Glossary';
import { AuditLog } from './pages/AuditLog';
import { Settings } from './pages/Settings';

function Home() {
  const role = useStore((s) => s.role);
  return <Navigate to={ROLE_HOME[role]} replace />;
}

function NotFound() {
  const role = useStore((s) => s.role);
  return (
    <>
      <Topbar crumbs={[{ label: 'Not found' }]} />
      <PageBody>
        <EmptyState title="This page doesn't exist">
          <LinkButton to={ROLE_HOME[role]} variant="primary" className="mt-2">
            Go to your home page
          </LinkButton>
        </EmptyState>
      </PageBody>
    </>
  );
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <Home /> },
      { path: 'sources', element: <Sources /> },
      { path: 'catalog', element: <Catalog /> },
      { path: 'products', element: <DataProducts /> },
      { path: 'products/:assetId', element: <Workspace /> },
      { path: 'products/:assetId/:tab', element: <Workspace /> },
      { path: 'inbox', element: <Inbox /> },
      { path: 'discover', element: <Discover /> },
      { path: 'glossary', element: <Glossary /> },
      { path: 'audit', element: <AuditLog /> },
      { path: 'settings', element: <Settings /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
