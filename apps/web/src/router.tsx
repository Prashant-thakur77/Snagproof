// Every screen in DESIGN.md has a route here. Pages under TabLayout get the bottom tab bar;
// item detail has its own bottom action bar; share and landing stand alone.
import { Outlet, ScrollRestoration, type RouteObject } from 'react-router';
import { TabBar } from './components';
import GalleryPage from './pages/GalleryPage';
import ItemDetailPage from './pages/ItemDetailPage';
import LandingPage from './pages/LandingPage';
import PunchListPage from './pages/PunchListPage';
import RecordPage from './pages/RecordPage';
import SharePage from './pages/SharePage';
import { TradePage, TradesPage } from './pages/TradesPage';
import WalkDetailPage from './pages/WalkDetailPage';
import ProcessedPage from './pages/ProcessedPage';
import RewalkPage from './pages/RewalkPage';
import WalksPage from './pages/WalksPage';
import { EmptyState, ButtonLink } from './components';
import AiCheckPage from './pages/AiCheckPage';
import CapturePage from './pages/CapturePage';
import AssistantPage from './pages/AssistantPage';
import EvalPage from './pages/EvalPage';
import { siteRoutes } from './site/routes';

/** Desktop (>= 768 px): the app in a centered 440 px column on Primer with hairline edges. */
function AppColumn() {
  return (
    <div className="min-h-dvh bg-primer md:mx-auto md:max-w-[var(--app-width)] md:border-x md:border-hairline">
      <ScrollRestoration />
      <Outlet />
    </div>
  );
}


function TabLayout() {
  return (
    <>
      <main className="pb-[calc(var(--tabbar-h)+var(--sab)+24px)]">
        <Outlet />
      </main>
      <TabBar />
    </>
  );
}

function NotFound() {
  return (
    <EmptyState
      className="pt-24"
      title="There’s no screen here."
      body="The link may be old. The punch list has everything that’s still open."
      action={<ButtonLink to="/app">Open the punch list</ButtonLink>}
    />
  );
}

export const routes: RouteObject[] = [
  { path: '/landing', element: <LandingPage /> },
  { path: '/check', element: <AiCheckPage /> },
  { path: '/capture', element: <CapturePage /> },
  { path: '/eval', element: <EvalPage /> },
  ...siteRoutes,
  {
    element: <AppColumn />,
    children: [
      {
        element: <TabLayout />,
        children: [
          { path: '/app', element: <PunchListPage /> },
          { path: '/walks', element: <WalksPage /> },
          { path: '/walks/:id', element: <WalkDetailPage /> },
          { path: '/walks/:id/rewalk', element: <RewalkPage /> },
          { path: '/walks/:id/processing', element: <ProcessedPage /> },
          { path: '/record', element: <RecordPage /> },
          { path: '/trades', element: <TradesPage /> },
          { path: '/trades/:trade', element: <TradePage /> },
        ],
      },
      { path: '/items/:id', element: <ItemDetailPage /> },
      { path: '/assistant', element: <AssistantPage /> },
      { path: '/share/item/:token', element: <SharePage /> },
      { path: '/dev/components', element: <GalleryPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
];
