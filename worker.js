const APP_VERSION = "2.0.0";
const BASE_PATH = "/accounts/ledger";

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    if (incoming.pathname !== BASE_PATH && !incoming.pathname.startsWith(BASE_PATH + "/")) {
      return new Response("Not found", { status: 404 });
    }

    const assetPath = incoming.pathname.slice(BASE_PATH.length) || "/";
    if (assetPath === "/api/version" && request.method === "GET") {
      return Response.json({
        version: APP_VERSION,
        latestVersion: APP_VERSION,
        releaseNotes: "RSS Account Ledger web release.",
      }, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (assetPath === "/api/health" && request.method === "GET") {
      return Response.json({ status: "ok", app: "RSS Account Ledger", version: APP_VERSION }, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (assetPath.startsWith("/api/")) {
      return Response.json({ error: "This optional server download endpoint is unavailable; use the browser download fallback." }, {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const assetUrl = new URL(request.url);
    assetUrl.pathname = assetPath;
    return env.ASSETS.fetch(new Request(assetUrl, request));
  },
};
