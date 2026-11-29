// Every screen in DESIGN.md has a route here. Pages under TabLayout get the bottom tab bar;
// item detail has its own bottom action bar; share and landing stand alone.
import { lazy, Suspense, type ReactNode } from 'react';
import { Outlet, ScrollRestoration, type RouteObject } from 'react-router';
import { TabBar } from './components';
import { EmptyState, ButtonLink } from './components';
import PunchListPage from './pages/PunchListPage';
import ItemDetailPage from './pages/ItemDetailPage';
import CapturePage from './pages/CapturePage';
import WalksPage from './pages/WalksPage';
import { siteRoutes } from './site/routes';

const GalleryPage = lazy(() => import('./pages/GalleryPage'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const RecordPage = lazy(() => import('./pages/RecordPage'));
const SharePage = lazy(() => import('./pages/SharePage'));
const WalkDetailPage = lazy(() => import('./pages/WalkDetailPage'));
const ProcessedPage = lazy(() => import('./pages/ProcessedPage'));
const RewalkPage = lazy(() => import('./pages/RewalkPage'));
const AiCheckPage = lazy(() => import('./pages/AiCheckPage'));
const AssistantPage = lazy(() => import('./pages/AssistantPage'));
const EvalPage = lazy(() => import('./pages/EvalPage'));
const ConsolePage = lazy(() => import('./pages/ConsolePage'));
const SweepPage = lazy(() => import('./pages/SweepPage'));
const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const AskPage = lazy(() => import('./pages/AskPage'));
const TradesPage = lazy(() => import('./pages/TradesPage').then((m) => ({ default: m.TradesPage })));
const TradePage = lazy(() => import('./pages/TradesPage').then((m) => ({ default: m.TradePage })));

// Field screens (punch list, item, walks, Capture) ship in the main bundle so they open offline from the
// service worker cache; the public site and less-used screens load on demand.
const page = (node: ReactNode) => <Suspense fallback={null}>{node}</Suspense>;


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
  { path: '/landing', element: page(<LandingPage />) },
  { path: '/check', element: page(<AiCheckPage />) },
  { path: '/capture', element: page(<CapturePage />) },
  { path: '/eval', element: page(<EvalPage />) },
  { path: '/console', element: page(<ConsolePage />) },
  { path: '/sweep', element: page(<SweepPage />) },
  { path: '/overview', element: page(<OverviewPage />) },
  { path: '/ask', element: page(<AskPage />) },
  ...siteRoutes,
  {
    element: <AppColumn />,
    children: [
      {
        element: <TabLayout />,
        children: [
          { path: '/app', element: page(<PunchListPage />) },
          { path: '/walks', element: page(<WalksPage />) },
          { path: '/walks/:id', element: page(<WalkDetailPage />) },
          { path: '/walks/:id/rewalk', element: page(<RewalkPage />) },
          { path: '/walks/:id/processing', element: page(<ProcessedPage />) },
          { path: '/record', element: page(<RecordPage />) },
          { path: '/trades', element: page(<TradesPage />) },
          { path: '/trades/:trade', element: page(<TradePage />) },
        ],
      },
      { path: '/items/:id', element: page(<ItemDetailPage />) },
      { path: '/assistant', element: page(<AssistantPage />) },
      { path: '/share/item/:token', element: page(<SharePage />) },
      { path: '/dev/components', element: page(<GalleryPage />) },
      { path: '*', element: <NotFound /> },
    ],
  },
];
