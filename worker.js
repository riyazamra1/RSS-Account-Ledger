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

    // RSS Account Ledger authentication proxy. Credentials and reset codes are
    // sent directly to the existing RSS Core service; no secrets are exposed here.
    if (assetPath.startsWith("/api/rss-core/")) {
      const coreBase = "https://rsscore.cv";
      const projectKey = "rss-account-ledger";
      const jsonHeaders = { "content-type": "application/json", "accept": "application/json" };
      const readBody = async () => {
        try { return await request.json(); } catch { return {}; }
      };
      const callCore = async (path, body) => {
        const response = await fetch(coreBase + path, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ ...body, project_key: projectKey }),
        });
        const text = await response.text();
        let data;
        try { data = JSON.parse(text); } catch { data = { error: text || "RSS Core request failed" }; }
        return { response, data };
      };
      const maskEmail = (email) => {
        const [name, domain] = String(email || "").split("@");
        if (!domain) return "";
        return (name.length < 3 ? name[0] || "" : name.slice(0, 2)) + "***@" + domain;
      };
      const mapUser = (user) => ({
        id: String(user?.id || ""),
        tenantId: "rss-core-" + String(user?.id || ""),
        email: String(user?.email || ""),
        username: String(user?.email || "").split("@")[0],
        fullName: String(user?.name || ""),
        businessName: String(user?.name || ""),
        role: "Admin",
        isWorkspaceOwner: true,
        hasPassword: true,
        emailVerified: Boolean(user?.email_verified),
        createdAt: new Date().toISOString(),
      });
      const sendJson = (data, status) => Response.json(data, {
        status,
        headers: { "Cache-Control": "no-store" },
      });
      if (request.method === "POST" && assetPath === "/api/rss-core/register") {
        const body = await readBody();
        const email = String(body.email || "").trim().toLowerCase();
        const displayName = String(body.fullName || body.businessName || "").trim();
        if (!email || !email.includes("@")) return sendJson({ error: "Enter a valid email address." }, 400);
        if (String(body.password || "").length < 8) return sendJson({ error: "Password must be at least 8 characters." }, 400);
        const { response, data } = await callCore("/api/v1/customer-auth/register", {
          email, password: body.password, display_name: displayName,
        });
        if (!response.ok) return sendJson(data, response.status);
        return sendJson({
          ok: true,
          emailVerificationRequired: Boolean(data.email_verification_required),
          user: mapUser({ id: "pending-" + email, email, name: displayName, email_verified: !data.email_verification_required }),
          token: "",
          message: data.email_verification_required
            ? "Account created. Check your email and verify your address before signing in."
            : "Account is ready. Please sign in.",
        }, 201);
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/login") {
        const body = await readBody();
        const email = String(body.identifier || "").trim().toLowerCase();
        if (!email || !email.includes("@")) return sendJson({ error: "Please sign in with your registered email address." }, 400);
        const { response, data } = await callCore("/api/v1/customer-auth/login", { email, password: body.password });
        if (!response.ok) return sendJson(data, response.status);
        return sendJson({ user: mapUser(data.user), token: data.token }, 200);
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/forgot-password/lookup") {
        const body = await readBody();
        const email = String(body.identifier || "").trim().toLowerCase();
        if (!email || !email.includes("@")) return sendJson({ error: "Enter your registered email address." }, 400);
        const { response, data } = await callCore("/api/v1/customer-auth/forgot-password", { email });
        if (!response.ok) return sendJson(data, response.status);
        return sendJson({
          found: true,
          fullName: "",
          maskedEmail: maskEmail(email),
          hasSecurityQuestion: true,
          securityQuestion: "Enter the six-digit password reset code sent to your email",
          hasRecoveryKey: false,
        }, 200);
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/forgot-password/reset") {
        const body = await readBody();
        const email = String(body.identifier || "").trim().toLowerCase();
        const code = String(body.proof || "").trim();
        const verified = await callCore("/api/v1/customer-auth/verify-password-reset", { email, code });
        if (!verified.response.ok) return sendJson(verified.data, verified.response.status);
        const reset = await callCore("/api/v1/customer-auth/reset-password", {
          email, reset_token: verified.data.reset_token, new_password: body.newPassword,
        });
        if (!reset.response.ok) return sendJson(reset.data, reset.response.status);
        return sendJson({ ok: true, message: reset.data.message || "Password changed. Sign in with your new password." }, 200);
      }
      return sendJson({ error: "Authentication endpoint not found." }, 404);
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
