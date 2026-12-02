const APP_VERSION = "2.0.1";
const BASE_PATH = "/accounts/ledger";

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    const pathname = incoming.pathname;

    // Cloudflare route matching is scoped to /accounts/ledger*. Some
    // edge/proxy paths may arrive already stripped; accept those only
    // inside this dedicated Worker route.
    let assetPath;
    if (pathname === BASE_PATH || pathname.startsWith(BASE_PATH + "/")) {
      assetPath = pathname.slice(BASE_PATH.length) || "/";
    } else if (pathname === "/" || pathname.startsWith("/api/") || pathname.startsWith("/assets/")) {
      assetPath = pathname;
    } else {
      return new Response("Not found", { status: 404 });
    }

    if (assetPath === "/api/version" && request.method === "GET") {
      return Response.json({
        version: APP_VERSION,
        latestVersion: APP_VERSION,
        releaseNotes: "RSS Account Ledger web release.",
      }, { headers: { "Cache-Control": "no-store" } });
    }

    if (assetPath === "/api/health" && request.method === "GET") {
      return Response.json({
        status: "ok",
        app: "RSS Account Ledger",
        version: APP_VERSION,
      }, { headers: { "Cache-Control": "no-store" } });
    }

    if (assetPath.startsWith("/api/")) {
      return Response.json({
        error: "This optional server download endpoint is unavailable; use the browser download fallback.",
      }, {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const assetUrl = new URL(request.url);
    assetUrl.pathname = assetPath;
    return env.ASSETS.fetch(new Request(assetUrl, request));
  },
};
