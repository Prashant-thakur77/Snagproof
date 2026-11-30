/** Client-side navigation from outside a route component: data routers follow popstate. */
export function go(path: string) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
