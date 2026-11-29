// Snagproof on Cloudflare: serve the static app; the 132 MB judge APK lives on Firebase Hosting
// (Cloudflare's 25 MB per-file limit), so send /apk/* there. Everything else is the SPA.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/apk/')) {
      return Response.redirect('https://snagproof-hybrid.web.app' + url.pathname, 302);
    }
    return env.ASSETS.fetch(request);
  },
};
