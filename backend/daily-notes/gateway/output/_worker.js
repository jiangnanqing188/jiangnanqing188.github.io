// Cloudflare Pages ingress. Keep authorization, CORS and storage in the bound Worker.
const routes = new Map([
  ['/health', ['GET']],
  ['/notes', ['GET', 'POST', 'OPTIONS']],
  ['/auth/start', ['GET']],
  ['/auth/callback', ['GET']],
  ['/session', ['GET', 'OPTIONS']],
]);

export default {
  fetch(request, env) {
    const allowed = routes.get(new URL(request.url).pathname);
    if (!allowed?.includes(request.method)) return new Response(null, { status: 404 });
    // Preserve the public origin; the Worker uses it for OAuth and session binding.
    return env.DAILY_NOTES.fetch(request);
  },
};
