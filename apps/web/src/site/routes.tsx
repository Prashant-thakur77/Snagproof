// Public site routes (built in Phase D). Until the site lands, "/" opens the punch list.
import { Navigate, type RouteObject } from 'react-router';

export const siteRoutes: RouteObject[] = [{ path: '/', element: <Navigate to="/app" replace /> }];
