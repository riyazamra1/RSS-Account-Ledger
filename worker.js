import { neon } from "@neondatabase/serverless";

const APP_VERSION = "2.0.3";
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
      const connectionString = env.NEON_DATABASE_URL || env.DATABASE_URL;
      if (!connectionString) {
        return Response.json({
          status: "degraded",
          app: "RSS Account Ledger",
          version: APP_VERSION,
          database: "not_configured",
        }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
      try {
        const sql = neon(connectionString);
        await sql.query("CREATE TABLE IF NOT EXISTS rss_account_ledger_workspaces (customer_id TEXT PRIMARY KEY, data JSONB NOT NULL DEFAULT '{}'::jsonb, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
        await sql.query("SELECT 1 AS health_check FROM rss_account_ledger_workspaces LIMIT 1");
        return Response.json({
          status: "ok",
          app: "RSS Account Ledger",
          version: APP_VERSION,
          database: "connected",
        }, { headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        const message = String(error?.message || error || "Unknown database error").slice(0, 180);
        const code = String(error?.code || error?.cause?.code || "DATABASE_QUERY_FAILED").slice(0, 40);
        console.error("Ledger Neon health check failed:", code, message);
        return Response.json({
          status: "degraded",
          app: "RSS Account Ledger",
          version: APP_VERSION,
          database: "unavailable",
          diagnostic: { code, message },
        }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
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

      const handleWorkspace = async () => {
        const token = (request.headers.get("authorization") || "").replace(/^Bearer\\s+/i, "").trim();
        if (!token) return sendJson({ error: "Authentication required. Please sign in." }, 401);
        const sessionResponse = await fetch(coreBase + "/api/v1/customer-auth/me", {
          method: "GET",
          headers: { Authorization: "Bearer " + token, Accept: "application/json" },
        });
        const sessionText = await sessionResponse.text();
        let session;
        try { session = JSON.parse(sessionText); } catch { session = {}; }
        if (!sessionResponse.ok || !session?.user?.id || session?.project?.key !== projectKey) {
          return sendJson({ error: "Your session is invalid or expired. Please sign in again." }, 401);
        }
        const connectionString = env.NEON_DATABASE_URL || env.DATABASE_URL;
        if (!connectionString) return sendJson({ error: "Cloud database is not configured. Please contact support." }, 503);
        try {
          const sql = neon(connectionString);
          await sql.query("CREATE TABLE IF NOT EXISTS rss_account_ledger_workspaces (customer_id TEXT PRIMARY KEY, data JSONB NOT NULL DEFAULT '{}'::jsonb, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
          const customerId = String(session.user.id);
          if (request.method === "GET" && assetPath === "/api/rss-core/workspace") {
            const rows = await sql.query("SELECT data, updated_at FROM rss_account_ledger_workspaces WHERE customer_id = $1 LIMIT 1", [customerId]);
            const row = rows[0];
            return sendJson({
              tenantId: "rss-core-" + customerId,
              updatedAt: row?.updated_at ? new Date(row.updated_at).toISOString() : new Date(0).toISOString(),
              data: row?.data ?? null,
              users: [],
            }, 200);
          }
          if (request.method === "POST" && assetPath === "/api/rss-core/workspace/initialize") {
            const body = await readBody();
            if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) return sendJson({ error: "Invalid initial workspace data." }, 400);
            const payload = JSON.stringify(body.data);
            if (payload.length > 12_000_000) return sendJson({ error: "Workspace data is too large." }, 413);
            const rows = await sql.query(
              "INSERT INTO rss_account_ledger_workspaces (customer_id, data, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (customer_id) DO NOTHING RETURNING updated_at",
              [customerId, payload]
            );
            return sendJson({ ok: true, created: rows.length > 0 }, 200);
          }
          if (request.method === "PUT" && assetPath === "/api/rss-core/workspace") {
            const body = await readBody();
            if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) return sendJson({ error: "Invalid workspace data." }, 400);
            const payload = JSON.stringify(body.data);
            if (payload.length > 12_000_000) return sendJson({ error: "Workspace data is too large." }, 413);
            const rows = await sql.query(
              "INSERT INTO rss_account_ledger_workspaces (customer_id, data, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (customer_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW() RETURNING updated_at",
              [customerId, payload]
            );
            return sendJson({ ok: true, updatedAt: new Date(rows[0].updated_at).toISOString() }, 200);
          }
          if (request.method === "PUT" && assetPath.startsWith("/api/rss-core/workspace/key/")) {
            const key = decodeURIComponent(assetPath.slice("/api/rss-core/workspace/key/".length));
            const allowed = new Set(["company", "daybook", "sales", "purchases", "customers", "suppliers", "banks", "salary", "staff_loans", "loans", "cheques", "expenses", "staffList", "history", "budgets", "currency_v2", "sheet_order"]);
            if (!allowed.has(key)) return sendJson({ error: "Workspace key is not allowed." }, 400);
            const body = await readBody();
            const value = JSON.stringify(body.value === undefined ? null : body.value);
            const rows = await sql.query(
              "INSERT INTO rss_account_ledger_workspaces (customer_id, data, updated_at) VALUES ($1, jsonb_build_object($2, $3::jsonb), NOW()) ON CONFLICT (customer_id) DO UPDATE SET data = rss_account_ledger_workspaces.data || jsonb_build_object($2, $3::jsonb), updated_at = NOW() RETURNING updated_at",
              [customerId, key, value]
            );
            return sendJson({ ok: true, updatedAt: new Date(rows[0].updated_at).toISOString() }, 200);
          }
          if (request.method === "POST" && assetPath === "/api/rss-core/workspace/reset") {
            await sql.query("DELETE FROM rss_account_ledger_workspaces WHERE customer_id = $1", [customerId]);
            return sendJson({ ok: true }, 200);
          }
          return sendJson({ error: "Workspace endpoint not found." }, 404);
        } catch (error) {
          console.error("Neon workspace request failed:", String(error));
          return sendJson({ error: "Unable to access the cloud database. Please retry." }, 500);
        }
      };
      if (assetPath === "/api/rss-core/workspace" ||
          assetPath === "/api/rss-core/workspace/reset" ||
          assetPath === "/api/rss-core/workspace/initialize" ||
          assetPath.startsWith("/api/rss-core/workspace/key/")) {
        return handleWorkspace();
      }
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
    const assetResponse = await env.ASSETS.fetch(new Request(assetUrl, request));

    // Always revalidate the app shell so a stale cached HTML document cannot
    // keep loading an older OAuth implementation after a deployment.
    if (assetPath === "/" || assetPath.endsWith(".html")) {
      const headers = new Headers(assetResponse.headers);
      headers.set("Cache-Control", "no-store, max-age=0");
      headers.set("Pragma", "no-cache");
      return new Response(assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      });
    }

    return assetResponse;
  },
};
