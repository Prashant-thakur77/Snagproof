// Public site routes. Layout and pages load as their own chunks (in parallel), so the app screens stay lean.
import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router';

const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default });

export const siteRoutes: RouteObject[] = [
  {
    lazy: page(() => import('./SiteLayout')),
    children: [
      { path: '/', lazy: page(() => import('./pages/Home')) },
      { path: '/how-it-works', lazy: page(() => import('./pages/HowItWorks')) },
      { path: '/hybrid', lazy: page(() => import('./pages/Hybrid')) },
      { path: '/proof', lazy: page(() => import('./pages/Proof')) },
      { path: '/field', lazy: page(() => import('./pages/Field')) },
      { path: '/pm', lazy: page(() => import('./pages/Pm')) },
      { path: '/get-started', lazy: page(() => import('./pages/GetStarted')) },
    ],
  },
];
