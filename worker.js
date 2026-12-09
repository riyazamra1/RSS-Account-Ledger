import { neon } from "@neondatabase/serverless";

const APP_VERSION = "2.0.8";
const BASE_PATH = "/accounts/ledger";

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    const pathname = incoming.pathname;
    const hostname = incoming.hostname.toLowerCase();

    // Keep the legacy URL live while serving the new branded domains.
    // The customer portal keeps /daybook in the address bar; its app shell
    // and API/assets continue using the existing /accounts/ledger base path.
    if (hostname === "rssledger.shop" && (pathname === "/" || pathname === "/index.html")) {
      const page = await env.ASSETS.fetch(new Request(new URL("/marketing.html", incoming), request));
      const headers = new Headers(page.headers);
      headers.set("Cache-Control", "public, max-age=300");
      return new Response(page.body, { status: page.status, statusText: page.statusText, headers });
    }

    let assetPath;
    if (hostname === "rssledger.shop" && (pathname === "/daybook" || pathname === "/daybook/")) {
      assetPath = "/";
    } else if (pathname === BASE_PATH || pathname.startsWith(BASE_PATH + "/")) {
      assetPath = pathname.slice(BASE_PATH.length) || "/";
    } else if (pathname === "/" || pathname.startsWith("/api/") || pathname.startsWith("/assets/")) {
      // Preserve the existing legacy rssapps.net Ledger route only.
      if (hostname !== "rssapps.net") {
        return new Response("Not found", { status: 404 });
      }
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
      const connectionString = env.RSS_ACCOUNT_LEDGER_DATABASE_URL || env.NEON_DATABASE_URL || env.DATABASE_URL;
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
        await sql.query("ALTER TABLE rss_account_ledger_workspaces ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()");
        // Verify write/read/delete against the exact workspace table used for ledger data.
        const healthCustomerId = "__rss_ledger_health_check__" + crypto.randomUUID();
        const healthPayload = JSON.stringify({ healthCheck: true, checkedAt: new Date().toISOString() });
        const writeCheck = await sql.query("INSERT INTO rss_account_ledger_workspaces (customer_id, data, updated_at) VALUES ($1, $2::jsonb, NOW()) RETURNING customer_id, data", [healthCustomerId, healthPayload]);
        const readCheck = await sql.query("SELECT customer_id, data FROM rss_account_ledger_workspaces WHERE customer_id = $1 LIMIT 1", [healthCustomerId]);
        if (writeCheck?.[0]?.customer_id !== healthCustomerId || readCheck?.[0]?.customer_id !== healthCustomerId || readCheck?.[0]?.data?.healthCheck !== true) {
          throw new Error("Neon workspace write/read verification failed");
        }
        await sql.query("DELETE FROM rss_account_ledger_workspaces WHERE customer_id = $1", [healthCustomerId]);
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
      const serviceToken = String(env.RSS_ACCOUNT_LEDGER_SERVICE_TOKEN || "");
      if (assetPath === "/api/rss-core/approval-notification" && request.method === "POST") {
        const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
        if (!serviceToken || supplied !== serviceToken) return Response.json({ error: "Unauthorized service request." }, { status: 401 });
        const body = await request.json().catch(() => ({}));
        const email = String(body.email || "").trim().toLowerCase();
        const fullName = String(body.fullName || "Customer").trim().slice(0, 120);
        if (!email.includes("@")) return Response.json({ error: "A valid customer email is required." }, { status: 400 });
        if (!env.RESEND_API_KEY) return Response.json({ error: "Email service is not configured." }, { status: 503 });
        const logoUrl = "https://rssapps.net/accounts/ledger/assets/rss_account_ledger_logo.png";
        const safeName = fullName.replace(/[&<>"]/g, "");
        const html = '<!doctype html><html><body style="margin:0;padding:32px;background:#f5f7f4;font-family:Arial,sans-serif;color:#17211b"><div style="max-width:600px;margin:auto;background:#fff;border:1px solid #e4e9e4;border-radius:16px;padding:32px"><div style="text-align:center"><img src="' + logoUrl + '" alt="RSS Account Ledger" style="max-width:220px;max-height:90px;object-fit:contain"></div><h2 style="color:#167a45">Your account is approved</h2><p>Hello ' + safeName + ',</p><p>Your RSS Account Ledger registration has been approved. You can now sign in and access your ledger workspace.</p><p style="margin-top:28px">Regards,<br><strong>RSS Account Ledger Support</strong></p><div style="border-top:1px solid #e7ece7;margin-top:28px;padding-top:20px;text-align:center"><img src="https://rssapps.net/accounts/ledger/assets/razeen_smart_solution_logo.png" alt="Razeen Smart Solution" style="max-width:190px;max-height:72px;object-fit:contain"><div style="font-size:12px;color:#66736a;margin-top:8px">Razeen Smart Solution</div></div></div></body></html>';
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json", "User-Agent": "RSS-Account-Ledger/2.0.7" },
          body: JSON.stringify({ from: "RSS Account Ledger Support <support@rssledger.shop>", to: [email], subject: "Your RSS Account Ledger account has been approved", html }),
        });
        if (!response.ok) {
          const detail = (await response.text()).slice(0, 240);
          console.error("Ledger approval email failed:", response.status, detail);
          return Response.json({ error: "Approval was saved, but the confirmation email could not be delivered." }, { status: 502 });
        }
        return Response.json({ ok: true, sent: true }, { headers: { "Cache-Control": "no-store" } });
      }
      const coreBase = "https://rsscore.cv";
      const projectKey = "rss-account-ledger";
      const jsonHeaders = { "content-type": "application/json", "accept": "application/json" };
      const readBody = async () => {
        try { return await request.json(); } catch { return {}; }
      };
        // This service credential stays server-side and is never returned to browser clients.
      const callCore = async (path, body, method = "POST", token = "", serviceAuth = false) => {
        const headers = { ...jsonHeaders };
        if (token) headers.Authorization = "Bearer " + token;
        else if (serviceAuth && env.RSS_ACCOUNT_LEDGER_SERVICE_TOKEN) headers.Authorization = "Bearer " + env.RSS_ACCOUNT_LEDGER_SERVICE_TOKEN;
        const response = await fetch(coreBase + path, {
          method,
          headers,
          ...(method === "GET" ? {} : { body: JSON.stringify({ ...body, project_key: projectKey }) }),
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

      // Transactional mail is sent from the Ledger Worker so the Resend key
      // never reaches the browser. Delivery failures must not block account access.
      const escapeEmailValue = (value, max = 500) => String(value ?? "").slice(0, max)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
      const sendLedgerEmailTemplate = async ({ from, to, templateId, variables, idempotencyKey }) => {
        if (!env.RESEND_API_KEY || !to) return false;
        try {
          const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + env.RESEND_API_KEY,
              "Content-Type": "application/json",
              "User-Agent": "RSS-Account-Ledger/2.0.5",
              ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
            },
            body: JSON.stringify({ from, to, template: { id: templateId, variables } }),
          });
          if (!response.ok) {
            const detail = (await response.text()).slice(0, 300);
            console.error("RSS Ledger email delivery failed:", response.status, detail);
            return false;
          }
          return true;
        } catch (error) {
          console.error("RSS Ledger email delivery request failed:", String(error).slice(0, 240));
          return false;
        }
      };
      const getLoginEmailContext = () => {
        const cf = request.cf || {};
        const location = [cf.city, cf.region, cf.country].filter(Boolean).join(", ") || "Not available";
        let loginTime = "Not available";
        try {
          loginTime = new Intl.DateTimeFormat("en-LK", {
            dateStyle: "medium", timeStyle: "long", timeZone: "Asia/Colombo",
          }).format(new Date());
        } catch {}
        return {
          LOGIN_TIME: loginTime,
          DEVICE: escapeEmailValue(request.headers.get("user-agent") || "Not available", 300),
          IP_ADDRESS: escapeEmailValue(request.headers.get("cf-connecting-ip") || "Not available", 100),
          LOCATION: escapeEmailValue(location, 200),
        };
      };
      const sendLoginNotification = async (user) => {
        if (!user?.email) return false;
        return sendLedgerEmailTemplate({
          from: "RSS Account Ledger Security <notification@rssledger.shop>",
          to: String(user.email).trim().toLowerCase(),
          templateId: "9ada4683-9d43-48f7-99d2-582253333642",
          variables: {
            USER_NAME: escapeEmailValue(user.fullName || "there", 120),
            ...getLoginEmailContext(),
          },
          idempotencyKey: "rss-ledger-login-" + String(user.id || "user") + "-" + crypto.randomUUID(),
        });
      };
      // Notify the workspace administrator when a Manager or Staff account signs in.
      // Prefer an explicit Admin staff account; fall back to the workspace contact email.
      const sendAdminLoginNotification = async (sql, user, ownerCustomerId) => {
        if (!user?.email || !ownerCustomerId || user.role === "Admin") return false;
        try {
          const adminRows = await sql.query(
            "SELECT email FROM rss_account_ledger_staff_users WHERE owner_customer_id = $1 AND role = 'Admin' AND lower(email) <> lower($2) ORDER BY created_at ASC",
            [ownerCustomerId, String(user.email).trim().toLowerCase()]
          );
          const workspaceRows = await sql.query(
            "SELECT data->'company'->>'email' AS admin_email, data->'company'->>'name' AS business_name FROM rss_account_ledger_workspaces WHERE customer_id = $1 LIMIT 1",
            [ownerCustomerId]
          );
          const recipients = [...new Set([
            ...adminRows.map((row) => String(row.email || "").trim().toLowerCase()),
            String(workspaceRows[0]?.admin_email || "").trim().toLowerCase(),
          ].filter((email) => email.includes("@") && email !== String(user.email).trim().toLowerCase()))];
          if (!recipients.length || !env.RESEND_API_KEY) return false;
          const context = getLoginEmailContext();
          const businessName = escapeEmailValue(workspaceRows[0]?.business_name || "Your Ledger workspace", 120);
          const userName = escapeEmailValue(user.fullName || user.email, 120);
          const role = escapeEmailValue(user.role || "Staff", 40);
          const html = '<!doctype html><html><body style="margin:0;padding:32px;background:#f5f7f4;font-family:Arial,sans-serif;color:#17211b"><div style="max-width:620px;margin:auto;background:#fff;border:1px solid #e4e9e4;border-radius:16px;padding:30px"><div style="text-align:center"><img src="https://rssapps.net/accounts/ledger/assets/rss_account_ledger_logo.png" alt="RSS Account Ledger" style="max-width:220px;max-height:90px;object-fit:contain"></div><h2 style="color:#b7791f">Manager / Staff login alert</h2><p>A team member has successfully signed in to ' + businessName + '.</p><table style="width:100%;border-collapse:collapse"><tr><td style="padding:9px;border-bottom:1px solid #eee">Name</td><td style="padding:9px;border-bottom:1px solid #eee"><strong>' + userName + '</strong></td></tr><tr><td style="padding:9px;border-bottom:1px solid #eee">Role</td><td style="padding:9px;border-bottom:1px solid #eee">' + role + '</td></tr><tr><td style="padding:9px;border-bottom:1px solid #eee">Email</td><td style="padding:9px;border-bottom:1px solid #eee">' + escapeEmailValue(user.email, 160) + '</td></tr><tr><td style="padding:9px;border-bottom:1px solid #eee">Login time</td><td style="padding:9px;border-bottom:1px solid #eee">' + escapeEmailValue(context.LOGIN_TIME, 100) + '</td></tr><tr><td style="padding:9px;border-bottom:1px solid #eee">Device</td><td style="padding:9px;border-bottom:1px solid #eee">' + context.DEVICE + '</td></tr><tr><td style="padding:9px;border-bottom:1px solid #eee">IP address</td><td style="padding:9px;border-bottom:1px solid #eee">' + context.IP_ADDRESS + '</td></tr><tr><td style="padding:9px">Location</td><td style="padding:9px">' + context.LOCATION + '</td></tr></table><p style="margin-top:26px">If this login was unexpected, review the staff account and change its access credentials.</p><div style="border-top:1px solid #e7ece7;margin-top:28px;padding-top:18px;text-align:center"><img src="https://rssapps.net/accounts/ledger/assets/razeen_smart_solution_logo.png" alt="Razeen Smart Solution" style="max-width:190px;max-height:72px;object-fit:contain"><div style="font-size:12px;color:#66736a;margin-top:8px">Razeen Smart Solution</div></div></div></body></html>';
          let delivered = false;
          for (const recipient of recipients) {
            const response = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: "Bearer " + env.RESEND_API_KEY,
                "Content-Type": "application/json",
                "User-Agent": "RSS-Account-Ledger/2.0.8",
                "Idempotency-Key": "rss-ledger-admin-login-" + String(user.id || "staff") + "-" + crypto.randomUUID(),
              },
              body: JSON.stringify({
                from: "RSS Account Ledger Security <notification@rssledger.shop>",
                to: [recipient],
                subject: "Security alert: " + (user.role || "Staff") + " login to " + (workspaceRows[0]?.business_name || "RSS Account Ledger"),
                html,
              }),
            });
            if (response.ok) delivered = true;
            else console.error("RSS Ledger admin login notification failed:", response.status, (await response.text()).slice(0, 240));
          }
          return delivered;
        } catch (error) {
          console.error("RSS Ledger admin login notification error:", String(error).slice(0, 240));
          return false;
        }
      };
      const sendWelcomeNotification = async (user) => {
        if (!user?.email || !user?.id) return false;
        return sendLedgerEmailTemplate({
          from: "RSS Account Ledger Support <support@rssledger.shop>",
          to: String(user.email).trim().toLowerCase(),
          templateId: "3601e16b-4b5c-4a9b-818e-548647610f4b",
          variables: { USER_NAME: escapeEmailValue(user.fullName || "there", 120) },
          idempotencyKey: "rss-ledger-welcome-" + String(user.id),
        });
      };
      const sendVerificationOtp = async (email, fullName, code, idempotencyKey) => {
        const safeCode = String(code || "").trim();
        if (!/^\d{6}$/.test(safeCode)) return false;
        return sendLedgerEmailTemplate({
          from: "RSS Account Ledger Verification <verify@rssledger.shop>",
          to: String(email || "").trim().toLowerCase(),
          templateId: "4f63adbb-65cd-4a21-bb8e-3f41f2f61119",
          variables: {
            USER_NAME: escapeEmailValue(fullName || "there", 120),
            VERIFICATION_CODE: safeCode,
          },
          idempotencyKey: idempotencyKey || "rss-ledger-verify-" + (await digestToken(String(email || "").trim().toLowerCase() + ":" + safeCode)),
        });
      };

      const sendWhatsAppVerificationOtp = async (phone, fullName, code) => {
        const baseUrl = String(env.RSS_WAHA_API_URL || "").trim().replace(/\/+$/, "");
        const apiKey = String(env.RSS_WAHA_API_KEY || "").trim();
        const session = String(env.RSS_WAHA_SESSION || "default").trim();
        const internationalPhone = String(phone || "").replace(/[^0-9]/g, "");
        if (!baseUrl || !apiKey || !session || !/^\+[1-9]\d{7,14}$/.test(String(phone || "")) || !internationalPhone) {
          return false;
        }
        try {
          const sessionResponse = await fetch(baseUrl + "/api/sessions/" + encodeURIComponent(session), {
            method: "GET",
            headers: { "X-Api-Key": apiKey, "Accept": "application/json" },
          });
          if (!sessionResponse.ok) return false;
          const sessionInfo = await sessionResponse.json().catch(() => null);
          if (String(sessionInfo?.status || "").toUpperCase() !== "WORKING") return false;
          const response = await fetch(baseUrl + "/api/sendText", {
            method: "POST",
            headers: {
              "X-Api-Key": apiKey,
              "Content-Type": "application/json",
              "Accept": "application/json",
            },
            body: JSON.stringify({
              session,
              chatId: internationalPhone + "@c.us",
              text: "Razeen Secure Solution — RSS Account Ledger\n\nYour verification code is " + code + ".\nIt expires in 10 minutes. Do not share this code with anyone.",
            }),
          });
          if (!response.ok) {
            console.error("RSS Ledger WhatsApp OTP delivery failed:", response.status);
            return false;
          }

          // WAHA may accept a send request before the recipient device receives it.
          // Confirm the message reaches the recipient device (ACK >= 2) before
          // treating WhatsApp as successful; otherwise use the email fallback.
          const sentMessage = await response.json().catch(() => null);
          const messageId = String(sentMessage?.id || sentMessage?.message?.id || "").trim();
          if (!messageId) {
            console.error("RSS Ledger WhatsApp OTP response did not include a message ID.");
            return false;
          }

          const encodedChatId = encodeURIComponent(internationalPhone + "@c.us");
          const encodedMessageId = encodeURIComponent(messageId);
          for (let attempt = 0; attempt < 5; attempt += 1) {
            if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 1000));
            try {
              const ackResponse = await fetch(
                baseUrl + "/api/" + encodeURIComponent(session) + "/chats/" + encodedChatId + "/messages/" + encodedMessageId,
                {
                  method: "GET",
                  headers: { "X-Api-Key": apiKey, "Accept": "application/json" },
                  signal: AbortSignal.timeout(2000),
                }
              );
              if (!ackResponse.ok) continue;
              const ackMessage = await ackResponse.json().catch(() => null);
              const ack = Number(ackMessage?.ack);
              if (ack >= 2) return true; // DEVICE, READ, or PLAYED
              if (ack === -1) {
                console.error("RSS Ledger WhatsApp OTP was rejected by WhatsApp.");
                return false;
              }
            } catch (ackError) {
              console.error("RSS Ledger WhatsApp OTP acknowledgement check failed:", String(ackError).slice(0, 160));
            }
          }
          console.error("RSS Ledger WhatsApp OTP was not confirmed on the recipient device; using email fallback.");
          return false;
        } catch (error) {
          console.error("RSS Ledger WhatsApp OTP request failed:", String(error).slice(0, 180));
          return false;
        }
      };
      const deliverRegistrationOtp = async (email, fullName, code, phone, idempotencyKey) => {
        if (await sendWhatsAppVerificationOtp(phone, fullName, code)) {
          return { sent: true, channel: "whatsapp" };
        }
        const emailSent = await sendVerificationOtp(email, fullName, code, idempotencyKey);
        return { sent: emailSent, channel: emailSent ? "email_fallback" : "none" };
      };

      const dbConnection = () => env.RSS_ACCOUNT_LEDGER_DATABASE_URL || env.NEON_DATABASE_URL || env.DATABASE_URL;
      const ensureStaffTables = async (sql) => {
        await sql.query("CREATE TABLE IF NOT EXISTS rss_account_ledger_workspaces (customer_id TEXT PRIMARY KEY, data JSONB NOT NULL DEFAULT '{}'::jsonb, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
        await sql.query(`
          CREATE TABLE IF NOT EXISTS rss_account_ledger_staff_users (
            id TEXT PRIMARY KEY,
            tenant_id TEXT NOT NULL,
            owner_customer_id TEXT NOT NULL,
            email TEXT NOT NULL,
            username TEXT NOT NULL,
            full_name TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('Admin','Manager','Accountant')),
            password_salt TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (tenant_id, email),
            UNIQUE (tenant_id, username)
          )
        `);
        // Existing installations may have an older staff table. CREATE TABLE IF NOT EXISTS
        // does not add columns to it, so migrate the schema before any staff query.
        await sql.query(`
          ALTER TABLE rss_account_ledger_staff_users
            ADD COLUMN IF NOT EXISTS id TEXT,
            ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS owner_customer_id TEXT NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS full_name TEXT NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'Accountant',
            ADD COLUMN IF NOT EXISTS password_salt TEXT NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS recovery_key_hash TEXT NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        `);
        await sql.query(`
          UPDATE rss_account_ledger_staff_users
          SET id = md5(random()::text || clock_timestamp()::text || ctid::text)
          WHERE id IS NULL OR id = ''
        `);
        await sql.query(`CREATE UNIQUE INDEX IF NOT EXISTS rss_account_ledger_staff_users_id_uidx ON rss_account_ledger_staff_users (id)`);
        await sql.query(`CREATE INDEX IF NOT EXISTS rss_account_ledger_staff_users_tenant_idx ON rss_account_ledger_staff_users (tenant_id)`);
        await sql.query(`
          CREATE TABLE IF NOT EXISTS rss_account_ledger_staff_sessions (
            token_hash TEXT PRIMARY KEY,
            staff_id TEXT NOT NULL REFERENCES rss_account_ledger_staff_users(id) ON DELETE CASCADE,
            owner_customer_id TEXT NOT NULL,
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await sql.query(`
          CREATE TABLE IF NOT EXISTS rss_account_ledger_active_sessions (
            user_id TEXT PRIMARY KEY,
            owner_customer_id TEXT NOT NULL,
            token_hash TEXT NOT NULL,
            expires_at TIMESTAMPTZ NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await sql.query(`
          CREATE TABLE IF NOT EXISTS rss_account_ledger_staff_login_choices (
            selection_hash TEXT NOT NULL,
            staff_id TEXT NOT NULL REFERENCES rss_account_ledger_staff_users(id) ON DELETE CASCADE,
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (selection_hash, staff_id)
          )
        `);
        await sql.query(`
          CREATE TABLE IF NOT EXISTS rss_account_ledger_trusted_devices (
            staff_id TEXT NOT NULL REFERENCES rss_account_ledger_staff_users(id) ON DELETE CASCADE,
            device_hash TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (staff_id, device_hash)
          )
        `);
        await sql.query(`
          CREATE TABLE IF NOT EXISTS rss_account_ledger_device_otp_challenges (
            challenge_hash TEXT PRIMARY KEY,
            staff_id TEXT NOT NULL REFERENCES rss_account_ledger_staff_users(id) ON DELETE CASCADE,
            owner_customer_id TEXT NOT NULL,
            device_hash TEXT NOT NULL,
            otp_hash TEXT NOT NULL,
            expires_at TIMESTAMPTZ NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0,
            consumed_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
      };
      const bytesToHex = (bytes) => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
      const digestToken = async (value) => bytesToHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
      const makePasswordHash = async (password, saltHex) => {
        const salt = new Uint8Array(saltHex.match(/.{2}/g).map(x => parseInt(x, 16)));
        const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
        const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
        return bytesToHex(bits);
      };
      const newRandomHex = (length = 16) => {
        const bytes = crypto.getRandomValues(new Uint8Array(length));
        return bytesToHex(bytes);
      };
      const createStaffSession = async (sql, selected) => {
        const token = newRandomHex(32);
        await sql.query("DELETE FROM rss_account_ledger_staff_sessions WHERE staff_id IN (SELECT id FROM rss_account_ledger_staff_users WHERE lower(email) = lower($1) OR lower(username) = lower($2))", [selected.email, selected.username]);
        await sql.query(
          "INSERT INTO rss_account_ledger_staff_sessions (token_hash, staff_id, owner_customer_id, expires_at) VALUES ($1,$2,$3,NOW() + INTERVAL '30 days')",
          [await digestToken(token), selected.id, selected.owner_customer_id]
        );
        await sql.query(
          "INSERT INTO rss_account_ledger_active_sessions (user_id, owner_customer_id, token_hash, expires_at, updated_at) VALUES ($1,$2,$3,NOW() + INTERVAL '30 days',NOW()) ON CONFLICT (user_id) DO UPDATE SET owner_customer_id=EXCLUDED.owner_customer_id, token_hash=EXCLUDED.token_hash, expires_at=EXCLUDED.expires_at, updated_at=NOW()",
          ["email:" + String(selected.email).trim().toLowerCase(), selected.owner_customer_id, await digestToken(token)]
        );
        return { user: publicStaffUser(selected), token };
      };
      const issueAdminDeviceOtp = async (sql, selected, deviceHash) => {
        const recent = await sql.query(
          "SELECT challenge_hash FROM rss_account_ledger_device_otp_challenges WHERE staff_id=$1 AND device_hash=$2 AND created_at>NOW()-INTERVAL '45 seconds' ORDER BY created_at DESC LIMIT 1",
          [selected.id, deviceHash]
        );
        if (recent[0]) throw new Error("A verification code was sent recently. Wait 45 seconds before requesting another code.");
        const challengeId = newRandomHex(32);
        const challengeHash = await digestToken(challengeId);
        const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
        const otpHash = await digestToken(challengeId + ":" + code + ":" + deviceHash);
        await sql.query(
          "DELETE FROM rss_account_ledger_device_otp_challenges WHERE staff_id=$1 AND device_hash=$2 AND consumed_at IS NULL",
          [selected.id, deviceHash]
        );
        await sql.query(
          "INSERT INTO rss_account_ledger_device_otp_challenges (challenge_hash,staff_id,owner_customer_id,device_hash,otp_hash,expires_at,attempts) VALUES ($1,$2,$3,$4,$5,NOW()+INTERVAL '10 minutes',0)",
          [challengeHash, selected.id, selected.owner_customer_id, deviceHash, otpHash]
        );
        const sent = await sendVerificationOtp(selected.email, selected.full_name, code, "rss-ledger-device-" + challengeHash);
        if (!sent) {
          await sql.query("DELETE FROM rss_account_ledger_device_otp_challenges WHERE challenge_hash=$1", [challengeHash]);
          throw new Error("We could not send the verification code to your registered email. Please try again.");
        }
        return {
          requiresDeviceVerification: true,
          challengeId,
          maskedEmail: maskEmail(selected.email),
          expiresInSeconds: 600,
          message: "A sign-in verification code was sent to your registered email address."
        };
      };
      const completeStaffLogin = async (sql, selected, deviceId) => {
        const deviceHash = await digestToken(deviceId);
        {
          // OTP is required for every staff role unless the device trust window is still active.
          const trusted = await sql.query(
            "SELECT staff_id FROM rss_account_ledger_trusted_devices WHERE staff_id=$1 AND device_hash=$2 AND created_at>NOW()-INTERVAL '8 hours' LIMIT 1",
            [selected.id, deviceHash]
          );
          if (!trusted[0]) return await issueAdminDeviceOtp(sql, selected, deviceHash);
          await sql.query(
            "UPDATE rss_account_ledger_trusted_devices SET last_used_at=NOW() WHERE staff_id=$1 AND device_hash=$2",
            [selected.id, deviceHash]
          );
        }
        const session = await createStaffSession(sql, selected);
        await sendLoginNotification({ id: selected.id, email: selected.email, fullName: selected.full_name });
        await sendAdminLoginNotification(sql, { id: selected.id, email: selected.email, fullName: selected.full_name, role: selected.role }, selected.owner_customer_id);
        return session;
      };
      const publicStaffUser = (row) => ({
        id: row.id, tenantId: row.tenant_id, email: row.email, username: row.username,
        fullName: row.full_name, businessName: "", role: row.role,
        isWorkspaceOwner: false, hasPassword: true, createdAt: new Date(row.created_at).toISOString(),
      });
      const getCoreOwner = async (token) => {
        const response = await fetch(coreBase + "/api/v1/customer-auth/me", {
          method: "GET", headers: { Authorization: "Bearer " + token, Accept: "application/json" },
        });
        const text = await response.text();
        let data; try { data = JSON.parse(text); } catch { data = {}; }
        if (!response.ok || !data?.user?.id || data?.project?.key !== projectKey) return null;
        return { customerId: String(data.user.id), user: mapUser(data.user), role: "Admin", owner: true };
      };
      const getPrincipal = async (sql, token) => {
        const tokenHash = await digestToken(token);
        const rows = await sql.query(`
          SELECT u.*, s.owner_customer_id FROM rss_account_ledger_staff_sessions s
          JOIN rss_account_ledger_staff_users u ON u.id = s.staff_id
          WHERE s.token_hash = $1 AND s.expires_at > NOW() LIMIT 1
        `, [tokenHash]);
        if (rows[0]) {
          const sessionKey = "email:" + String(rows[0].email).trim().toLowerCase();
          const active = await sql.query("SELECT token_hash, expires_at FROM rss_account_ledger_active_sessions WHERE user_id = $1 LIMIT 1", [sessionKey]);
          if (!active[0] || active[0].token_hash !== tokenHash || new Date(active[0].expires_at).getTime() <= Date.now()) return null;
          return { customerId: String(rows[0].owner_customer_id), user: publicStaffUser(rows[0]), role: rows[0].role, owner: false };
        }
        const owner = await getCoreOwner(token);
        if (!owner) return null;
        const ownerSessionKey = "email:" + String(owner.user.email || "").trim().toLowerCase();
        const active = await sql.query("SELECT token_hash, expires_at FROM rss_account_ledger_active_sessions WHERE user_id = $1 LIMIT 1", [ownerSessionKey]);
        if (!active[0] || active[0].token_hash !== tokenHash || new Date(active[0].expires_at).getTime() <= Date.now()) return null;
        return owner;
      };

      const handleWorkspace = async () => {
        const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
        if (!token) return sendJson({ error: "Authentication required. Please sign in." }, 401);
        const connectionString = env.RSS_ACCOUNT_LEDGER_DATABASE_URL || env.NEON_DATABASE_URL || env.DATABASE_URL;
        if (!connectionString) return sendJson({ error: "Cloud database is not configured. Please contact support." }, 503);
        try {
          const sql = neon(connectionString);
          await ensureStaffTables(sql);
          await sql.query("CREATE TABLE IF NOT EXISTS rss_account_ledger_workspaces (customer_id TEXT PRIMARY KEY, data JSONB NOT NULL DEFAULT '{}'::jsonb, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
          const principal = await getPrincipal(sql, token);
          if (!principal) return sendJson({ error: "Your session is invalid or expired. Please sign in again." }, 401);
          const customerId = principal.customerId;
          const publishWorkspaceUpdate = async (updatedAt, key) => {
            try {
              if (!env.WORKSPACE_SYNC_HUB) return;
              const id = env.WORKSPACE_SYNC_HUB.idFromName("tenant:" + customerId);
              const hub = env.WORKSPACE_SYNC_HUB.get(id);
              await hub.fetch("https://workspace-sync.internal/publish", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ type: "workspace-updated", updatedAt: updatedAt ? new Date(updatedAt).toISOString() : new Date().toISOString(), key: key || "workspace" }),
              });
            } catch (error) {
              // Neon remains authoritative. A missed notification is recovered by the one-second client fallback.
              console.warn("Workspace realtime notification failed:", String(error).slice(0, 180));
            }
          };
          if (request.method === "GET" && assetPath === "/api/rss-core/workspace/events") {
            if (!env.WORKSPACE_SYNC_HUB) return sendJson({ error: "Realtime sync is temporarily unavailable." }, 503);
            const id = env.WORKSPACE_SYNC_HUB.idFromName("tenant:" + customerId);
            return env.WORKSPACE_SYNC_HUB.get(id).fetch("https://workspace-sync.internal/subscribe");
          }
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
            if (!principal.owner && principal.role !== "Admin") return sendJson({ error: "Only an Admin can initialize company workspace data." }, 403);
            const body = await readBody();
            if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) return sendJson({ error: "Invalid initial workspace data." }, 400);
            const payload = JSON.stringify(body.data);
            if (payload.length > 12_000_000) return sendJson({ error: "Workspace data is too large." }, 413);
            const rows = await sql.query(
              "INSERT INTO rss_account_ledger_workspaces (customer_id, data, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (customer_id) DO NOTHING RETURNING updated_at",
              [customerId, payload]
            );
            if (rows.length > 0) await publishWorkspaceUpdate(rows[0].updated_at, "workspace");
            return sendJson({ ok: true, created: rows.length > 0 }, 200);
          }
          if (request.method === "PUT" && assetPath === "/api/rss-core/workspace") {
            const body = await readBody();
            if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) return sendJson({ error: "Invalid workspace data." }, 400);
            const existing = await sql.query("SELECT data FROM rss_account_ledger_workspaces WHERE customer_id = $1 LIMIT 1", [customerId]);
            const currentData = existing[0]?.data && typeof existing[0].data === "object" ? existing[0].data : {};
            const incomingData = { ...body.data };
            const canEditOpeningBalances = Boolean(principal.owner) || principal.role === "Admin" || principal.role === "Accountant";
            if (!canEditOpeningBalances && Array.isArray(incomingData.banks)) {
              const existingBanks = Array.isArray(currentData.banks) ? currentData.banks : [];
              const existingBalances = new Map(existingBanks.map((bank) => [String(bank.id), Number(bank.openingBalance) || 0]));
              incomingData.banks = incomingData.banks.map((bank) => ({
                ...bank,
                openingBalance: existingBalances.has(String(bank.id))
                  ? existingBalances.get(String(bank.id))
                  : 0,
              }));
            }
            if (!principal.owner && principal.role !== "Admin") {
              if (JSON.stringify(incomingData.company ?? null) !== JSON.stringify(currentData.company ?? null)) {
                return sendJson({ error: "Only an Admin can edit company details." }, 403);
              }
              if (principal.role === "Accountant") {
                const allowedKeys = new Set(["daybook", "sales", "purchases", "customers", "suppliers", "banks", "cheques", "expenses", "history", "currency_v2", "sheet_order"]);
                const mergedData = { ...currentData };
                for (const key of allowedKeys) {
                  if (Object.prototype.hasOwnProperty.call(incomingData, key)) mergedData[key] = incomingData[key];
                }
                body.data = mergedData;
              }
            }
            const payload = JSON.stringify(body.data);
            if (payload.length > 12_000_000) return sendJson({ error: "Workspace data is too large." }, 413);
            const rows = await sql.query(
              "INSERT INTO rss_account_ledger_workspaces (customer_id, data, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (customer_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW() RETURNING updated_at, data",
              [customerId, payload]
            );
            if (!rows?.[0]?.updated_at || !rows?.[0]?.data) throw new Error("Neon did not return the saved workspace row");
            await publishWorkspaceUpdate(rows[0].updated_at, "workspace");
            return sendJson({ ok: true, verified: true, updatedAt: new Date(rows[0].updated_at).toISOString() }, 200);
          }
          if (request.method === "PUT" && assetPath.startsWith("/api/rss-core/workspace/key/")) {
            const key = decodeURIComponent(assetPath.slice("/api/rss-core/workspace/key/".length));
            const allowed = new Set(["company", "daybook", "sales", "purchases", "customers", "suppliers", "banks", "salary", "staff_loans", "loans", "cheques", "expenses", "staffList", "history", "budgets", "currency_v2", "sheet_order"]);
            if (!allowed.has(key)) return sendJson({ error: "Workspace key is not allowed." }, 400);
            if (key === "company" && !principal.owner && principal.role !== "Admin") return sendJson({ error: "Only an Admin can edit company details." }, 403);
            if (principal.role === "Accountant" && !principal.owner && !["daybook", "sales", "purchases", "customers", "suppliers", "banks", "cheques", "expenses", "history", "currency_v2", "sheet_order"].includes(key)) return sendJson({ error: "Your role does not have permission to update this feature." }, 403);
            const body = await readBody();
            let workspaceValue = body.value === undefined ? null : body.value;
            if (key === "banks" && !principal.owner && principal.role !== "Admin" && principal.role !== "Accountant") {
              const existing = await sql.query("SELECT data FROM rss_account_ledger_workspaces WHERE customer_id = $1 LIMIT 1", [customerId]);
              const currentData = existing[0]?.data && typeof existing[0].data === "object" ? existing[0].data : {};
              const existingBanks = Array.isArray(currentData.banks) ? currentData.banks : [];
              const existingBalances = new Map(existingBanks.map((bank) => [String(bank.id), Number(bank.openingBalance) || 0]));
              if (!Array.isArray(workspaceValue)) return sendJson({ error: "Invalid bank accounts list." }, 400);
              workspaceValue = workspaceValue.map((bank) => ({
                ...bank,
                openingBalance: existingBalances.has(String(bank.id))
                  ? existingBalances.get(String(bank.id))
                  : 0,
              }));
            }
            const value = JSON.stringify(workspaceValue);
            const rows = await sql.query(
              "INSERT INTO rss_account_ledger_workspaces (customer_id, data, updated_at) VALUES ($1, jsonb_build_object($2::text, $3::jsonb), NOW()) ON CONFLICT (customer_id) DO UPDATE SET data = COALESCE(rss_account_ledger_workspaces.data, '{}'::jsonb) || jsonb_build_object($2::text, $3::jsonb), updated_at = NOW() RETURNING updated_at, data",
              [customerId, key, value]
            );
            if (!rows?.[0]?.updated_at || !rows?.[0]?.data || !Object.prototype.hasOwnProperty.call(rows[0].data, key)) {
              throw new Error("Neon did not confirm the saved workspace key: " + key);
            }
            await publishWorkspaceUpdate(rows[0].updated_at, key);
            return sendJson({ ok: true, verified: true, key, updatedAt: new Date(rows[0].updated_at).toISOString() }, 200);
          }
          if (assetPath === "/api/rss-core/user-preferences/sheet-order") {
            await sql.query("CREATE TABLE IF NOT EXISTS rss_account_ledger_user_preferences (customer_id TEXT NOT NULL, user_id TEXT NOT NULL, preference_key TEXT NOT NULL, value JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (customer_id, user_id, preference_key))");
            const userId = String(principal.user?.id || "");
            if (!userId) return sendJson({ error: "Unable to identify the signed-in user." }, 401);
            if (request.method === "GET") {
              const rows = await sql.query(
                "SELECT value FROM rss_account_ledger_user_preferences WHERE customer_id = $1 AND user_id = $2 AND preference_key = 'sheet_order' LIMIT 1",
                [customerId, userId]
              );
              return sendJson({ value: rows[0]?.value ?? null }, 200);
            }
            if (request.method === "PUT") {
              const body = await readBody();
              if (!Array.isArray(body.value) || body.value.length > 40 || body.value.some((item) => typeof item !== "string")) {
                return sendJson({ error: "Invalid sheet order." }, 400);
              }
              const value = JSON.stringify(body.value);
              await sql.query(
                "INSERT INTO rss_account_ledger_user_preferences (customer_id, user_id, preference_key, value, updated_at) VALUES ($1, $2, 'sheet_order', $3::jsonb, NOW()) ON CONFLICT (customer_id, user_id, preference_key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()",
                [customerId, userId, value]
              );
              return sendJson({ ok: true }, 200);
            }
            return sendJson({ error: "Method not allowed." }, 405);
          }
          if (request.method === "POST" && assetPath === "/api/rss-core/workspace/reset") {
            if (!principal.owner && principal.role !== "Admin") return sendJson({ error: "Only an Admin can reset the workspace." }, 403);
            await sql.query("DELETE FROM rss_account_ledger_workspaces WHERE customer_id = $1", [customerId]);
            await publishWorkspaceUpdate(new Date().toISOString(), "workspace");
            return sendJson({ ok: true }, 200);
          }
          return sendJson({ error: "Workspace endpoint not found." }, 404);
        } catch (error) {
          const message = String(error?.message || error || "Unknown Neon workspace error").slice(0, 220);
          const code = String(error?.code || error?.cause?.code || "NEON_WORKSPACE_WRITE_FAILED").slice(0, 50);
          console.error("Neon workspace request failed:", code, message, error?.stack || "");
          return sendJson({
            error: "Unable to access the cloud database. Your local recovery copy is retained.",
            diagnosticCode: code,
            diagnostic: message,
          }, 500);
        }
      };
      if (assetPath === "/api/rss-core/workspace" ||
          assetPath === "/api/rss-core/workspace/reset" ||
          assetPath === "/api/rss-core/workspace/initialize" ||
          assetPath.startsWith("/api/rss-core/workspace/key/") ||
          assetPath === "/api/rss-core/workspace/events" ||
          assetPath === "/api/rss-core/user-preferences/sheet-order") {
        return handleWorkspace();
      }
      if (assetPath === "/api/rss-core/staff" || assetPath.startsWith("/api/rss-core/staff/")) {
        const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
        if (!token) return sendJson({ error: "Authentication required. Please sign in." }, 401);
        const connectionString = dbConnection();
        if (!connectionString) return sendJson({ error: "Ledger database is not configured." }, 503);
        try {
          const sql = neon(connectionString);
          await ensureStaffTables(sql);
          const principal = await getPrincipal(sql, token);
          if (!principal) return sendJson({ error: "Your session is invalid or expired. Please sign in again." }, 401);
          const staffPath = assetPath.slice("/api/rss-core/staff".length);
          if (request.method === "GET" && !staffPath) {
            const rows = await sql.query("SELECT * FROM rss_account_ledger_staff_users WHERE tenant_id = $1 ORDER BY created_at ASC", ["rss-core-" + principal.customerId]);
            return sendJson({ users: [principal.user, ...rows.map(publicStaffUser)] }, 200);
          }
          if (request.method === "POST" && !staffPath) {
            if (!principal.owner && !["Admin", "Manager"].includes(principal.role)) return sendJson({ error: "You do not have permission to add staff accounts." }, 403);
            const body = await readBody();
            const fullName = String(body.fullName || "").trim();
            const email = String(body.email || "").trim().toLowerCase();
            const username = String(body.username || "").trim().toLowerCase();
            const password = String(body.password || "");
            const role = ["Admin", "Manager", "Accountant"].includes(body.role) ? body.role : "Accountant";
            if (!fullName || !email.includes("@") || !username || password.length < 4) return sendJson({ error: "Enter a name, valid email, username, and password of at least 4 characters." }, 400);
            if (role === "Admin" && !principal.owner) return sendJson({ error: "Only the workspace owner can create Admin accounts." }, 403);
            const id = crypto.randomUUID();
            const salt = newRandomHex(16);
            const passwordHash = await makePasswordHash(password, salt);
            const recoveryKey = "RSS-STAFF-" + newRandomHex(12).toUpperCase();
            const recoveryKeyHash = await digestToken(recoveryKey);
            const tenantId = "rss-core-" + principal.customerId;
            const duplicate = await sql.query(
              "SELECT id FROM rss_account_ledger_staff_users WHERE tenant_id = $1 AND (LOWER(email) = $2 OR LOWER(username) = $3) LIMIT 1",
              [tenantId, email, username]
            );
            if (duplicate.length) return sendJson({ error: "That email address or username is already in use." }, 409);
            const rows = await sql.query(
              "INSERT INTO rss_account_ledger_staff_users (id,tenant_id,owner_customer_id,email,username,full_name,role,password_salt,password_hash,recovery_key_hash) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *",
              [id, tenantId, principal.customerId, email, username, fullName, role, salt, passwordHash, recoveryKeyHash]
            );
            return sendJson({ user: publicStaffUser(rows[0]), recoveryKey }, 201);
          }
          const recoveryKeyMatch = staffPath.match(/^\/([^/]+)\/recovery-key$/);
          if (request.method === "POST" && recoveryKeyMatch) {
            if (!principal.owner && principal.role !== "Admin") return sendJson({ error: "Only an Admin can regenerate staff recovery keys." }, 403);
            const targetId = decodeURIComponent(recoveryKeyMatch[1]);
            const recoveryKey = "RSS-STAFF-" + newRandomHex(12).toUpperCase();
            await sql.query("UPDATE rss_account_ledger_staff_users SET recovery_key_hash = $1 WHERE id = $2 AND tenant_id = $3", [await digestToken(recoveryKey), targetId, "rss-core-" + principal.customerId]);
            return sendJson({ recoveryKey }, 200);
          }
          const passwordMatch = staffPath.match(/^\/([^/]+)\/password$/);
          if (request.method === "PUT" && passwordMatch) {
            const body = await readBody();
            const targetId = decodeURIComponent(passwordMatch[1]);
            const rows = await sql.query("SELECT * FROM rss_account_ledger_staff_users WHERE id = $1 AND tenant_id = $2 LIMIT 1", [targetId, "rss-core-" + principal.customerId]);
            if (!rows[0]) return sendJson({ error: "Staff account not found." }, 404);
            if (targetId !== principal.user.id && !principal.owner && principal.role !== "Admin") return sendJson({ error: "You do not have permission to change this password." }, 403);
            if (targetId === principal.user.id && !principal.owner) {
              const oldHash = await makePasswordHash(String(body.currentPassword || ""), rows[0].password_salt);
              if (oldHash !== rows[0].password_hash) return sendJson({ error: "Current password is incorrect." }, 400);
            }
            if (String(body.newPassword || "").length < 4) return sendJson({ error: "New password must be at least 4 characters." }, 400);
            const salt = newRandomHex(16);
            const hash = await makePasswordHash(String(body.newPassword), salt);
            const updated = await sql.query("UPDATE rss_account_ledger_staff_users SET password_salt=$1,password_hash=$2 WHERE id=$3 RETURNING *", [salt, hash, targetId]);
            return sendJson({ user: publicStaffUser(updated[0]) }, 200);
          }
          const deleteMatch = staffPath.match(/^\/([^/]+)$/);
          if (request.method === "DELETE" && deleteMatch) {
            const targetId = decodeURIComponent(deleteMatch[1]);
            if (!principal.owner && principal.role !== "Admin") return sendJson({ error: "Only the workspace owner or Admin can remove staff accounts." }, 403);
            if (targetId === principal.user.id) return sendJson({ error: "You cannot delete the account currently signed in." }, 400);
            await sql.query("DELETE FROM rss_account_ledger_staff_users WHERE id=$1 AND tenant_id=$2", [targetId, "rss-core-" + principal.customerId]);
            return sendJson({ ok: true }, 200);
          }
          return sendJson({ error: "Staff endpoint not found." }, 404);
        } catch (error) {
          const message = String(error?.message || error || "");
          if (message.toLowerCase().includes("duplicate key")) return sendJson({ error: "That email address or username is already in use." }, 409);
          const rawDiagnosticCode = String(error?.code || error?.cause?.code || "STAFF_REQUEST_FAILED").slice(0, 40);
          // Numeric driver codes alone (for example "9") are not actionable.
          // Include the database/driver message so the failing operation can be identified.
          const diagnosticCode = message
            ? (rawDiagnosticCode + ": " + message.slice(0, 180)).slice(0, 220)
            : rawDiagnosticCode;
          console.error("Ledger staff endpoint failed:", diagnosticCode, error?.stack || "");
          return sendJson({
            error: "Unable to process the staff account request. Please retry.",
            diagnosticCode,
          }, 500);
        }
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/register") {
        const body = await readBody();
        const email = String(body.email || "").trim().toLowerCase();
        const displayName = String(body.fullName || body.businessName || "").trim();
        if (!email || !email.includes("@")) return sendJson({ error: "Enter a valid email address." }, 400);
        if (String(body.password || "").length < 8) return sendJson({ error: "Password must be at least 8 characters." }, 400);
        const whatsappPhone = String(body.whatsappPhone || "").trim();
        if (whatsappPhone && ! /^\+[1-9]\d{7,14}$/.test(whatsappPhone)) return sendJson({ error: "Enter your WhatsApp number in international format, for example +94771234567." }, 400);
        const { response, data } = await callCore("/api/v1/customer-auth/register", {
          email, password: body.password, display_name: displayName, whatsapp_phone: whatsappPhone,
        }, "POST", "", true);
        if (!response.ok) return sendJson(data, response.status);
        const verificationCode = data.verification_code || data.verificationCode || data.email_verification_code || data.otp;
        let deliveryChannel = "email_fallback";
        if (data.email_verification_required && verificationCode) {
          const delivery = await deliverRegistrationOtp(email, displayName, verificationCode, whatsappPhone);
          deliveryChannel = delivery.channel;
          if (!delivery.sent) return sendJson({ error: "Your account was created, but WhatsApp and email verification delivery both failed. Please request a new code later." }, 502);
        } else if (!data.email_verification_required) {
          await sendWelcomeNotification(mapUser(data.user || data.customer || { id: "new-" + email, email, name: displayName, email_verified: true }));
        }
        const otpRequired = Boolean(data.email_verification_required && verificationCode);
        return sendJson({
          ok: true,
          emailVerificationRequired: otpRequired,
          approvalStatus: data.pending_approval ? "pending" : undefined,
          verificationExpiresAt: data.verification_expires_at || undefined,
          user: mapUser({ id: "pending-" + email, email, name: displayName, email_verified: !data.email_verification_required }),
          token: "",
          message: otpRequired
            ? (deliveryChannel === "whatsapp" ? "Account created. Check WhatsApp for your six-digit verification code." : "WhatsApp delivery was unavailable. A six-digit verification code was sent to your email.")
            : data.email_verification_required
              ? "Account created. Open the verification link sent to your email, then sign in."
              : data.pending_approval
                ? "Your email is verified. Your Ledger account is waiting for administrator approval."
                : "Account is ready. Please sign in.",
        }, 201);
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/select-company") {
        const body = await readBody();
        const selectionToken = String(body.selectionToken || "");
        const staffId = String(body.staffId || "");
        const deviceId = String(body.deviceId || "");
        if (!selectionToken || !staffId) return sendJson({ error: "Choose a company to continue." }, 400);
        if (!/^[A-Za-z0-9_-]{20,128}$/.test(deviceId)) return sendJson({ error: "This browser could not identify the device. Refresh and try again." }, 400);
        const connectionString = dbConnection();
        if (!connectionString) return sendJson({ error: "Ledger database is not configured." }, 503);
        try {
          const sql = neon(connectionString);
          await ensureStaffTables(sql);
          const selectionHash = await digestToken(selectionToken);
          const choices = await sql.query(
            "SELECT u.* FROM rss_account_ledger_staff_login_choices c JOIN rss_account_ledger_staff_users u ON u.id = c.staff_id WHERE c.selection_hash = $1 AND c.staff_id = $2 AND c.expires_at > NOW() LIMIT 1",
            [selectionHash, staffId]
          );
          if (!choices[0]) return sendJson({ error: "Company selection expired. Please sign in again." }, 401);
          const selected = choices[0];
          await sql.query("DELETE FROM rss_account_ledger_staff_login_choices WHERE selection_hash = $1", [selectionHash]);
          return sendJson(await completeStaffLogin(sql, selected, deviceId), 200);
        } catch (error) {
          console.error("Ledger company selection failed:", String(error));
          return sendJson({ error: String(error?.message || "Unable to select this company. Please sign in again.").slice(0, 220) }, 503);
        }
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/login") {
        const body = await readBody();
        const identifier = String(body.identifier || "").trim().toLowerCase();
        const password = String(body.password || "");
        const deviceId = String(body.deviceId || "");
        if (!identifier || !password) return sendJson({ error: "Enter your email/username and password." }, 400);
        if (!/^[A-Za-z0-9_-]{20,128}$/.test(deviceId)) return sendJson({ error: "This browser could not identify the device. Refresh and try again." }, 400);
        const connectionString = dbConnection();
        if (connectionString) {
          try {
            const sql = neon(connectionString);
            await ensureStaffTables(sql);
            const matches = await sql.query(
              "SELECT * FROM rss_account_ledger_staff_users WHERE lower(email) = $1 OR lower(username) = $1 ORDER BY created_at ASC",
              [identifier]
            );
            const validMatches = [];
            for (const candidate of matches) {
              const expected = await makePasswordHash(password, candidate.password_salt);
              if (expected === candidate.password_hash) validMatches.push(candidate);
            }
            if (matches.length && !validMatches.length) return sendJson({ error: "Invalid email/username or password." }, 401);
            if (validMatches.length > 1) {
              const selectionToken = newRandomHex(32);
              const selectionHash = await digestToken(selectionToken);
              const choices = [];
              for (const candidate of validMatches) {
                await sql.query(
                  "INSERT INTO rss_account_ledger_staff_login_choices (selection_hash, staff_id, expires_at) VALUES ($1,$2,NOW() + INTERVAL '10 minutes') ON CONFLICT (selection_hash, staff_id) DO UPDATE SET expires_at = EXCLUDED.expires_at",
                  [selectionHash, candidate.id]
                );
                const workspace = await sql.query(
                  "SELECT data->'company'->>'name' AS business_name FROM rss_account_ledger_workspaces WHERE customer_id = $1 LIMIT 1",
                  [candidate.owner_customer_id]
                );
                choices.push({
                  staffId: candidate.id,
                  tenantId: candidate.tenant_id,
                  businessName: String(workspace[0]?.business_name || "Company Ledger"),
                  role: candidate.role,
                });
              }
              return sendJson({ requiresCompanySelection: true, selectionToken, companies: choices }, 200);
            }
            if (validMatches.length === 1) {
              return sendJson(await completeStaffLogin(sql, validMatches[0], deviceId), 200);
            }
          } catch (error) {
            console.error("Ledger staff login failed:", String(error));
            return sendJson({ error: String(error?.message || "Unable to access the Ledger account database. Please retry.").slice(0, 220) }, 503);
          }
        }
        if (!identifier.includes("@")) return sendJson({ error: "Please sign in with your registered email address." }, 400);
        const { response, data } = await callCore("/api/v1/customer-auth/login", { email: identifier, password });
        if (!response.ok) return sendJson(data, response.status);
        const ownerUser = mapUser(data.user);
        if (connectionString && data.token && ownerUser.id) {
          const sql = neon(connectionString);
          await ensureStaffTables(sql);
          await sql.query(
            "INSERT INTO rss_account_ledger_active_sessions (user_id, owner_customer_id, token_hash, expires_at, updated_at) VALUES ($1,$2,$3,NOW() + INTERVAL '30 days',NOW()) ON CONFLICT (user_id) DO UPDATE SET owner_customer_id=EXCLUDED.owner_customer_id, token_hash=EXCLUDED.token_hash, expires_at=EXCLUDED.expires_at, updated_at=NOW()",
            ["email:" + String(ownerUser.email || "").trim().toLowerCase(), ownerUser.id, await digestToken(data.token)]
          );
        }
        await sendLoginNotification({ id: ownerUser.id, email: ownerUser.email, fullName: ownerUser.fullName });
        return sendJson({ user: ownerUser, token: data.token }, 200);
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/verify-login-device") {
        const body = await readBody();
        const challengeId = String(body.challengeId || "");
        const code = String(body.code || "").trim();
        const deviceId = String(body.deviceId || "");
        if (!challengeId || !/^\d{6}$/.test(code) || !/^[A-Za-z0-9_-]{20,128}$/.test(deviceId)) {
          return sendJson({ error: "Enter the six-digit verification code." }, 400);
        }
        const connectionString = dbConnection();
        if (!connectionString) return sendJson({ error: "Ledger database is not configured." }, 503);
        try {
          const sql = neon(connectionString);
          await ensureStaffTables(sql);
          const deviceHash = await digestToken(deviceId);
          const challengeHash = await digestToken(challengeId);
          const rows = await sql.query(
            "SELECT c.*,u.email,u.full_name,u.role,u.username,u.tenant_id,u.created_at FROM rss_account_ledger_device_otp_challenges c JOIN rss_account_ledger_staff_users u ON u.id=c.staff_id WHERE c.challenge_hash=$1 AND c.device_hash=$2 AND c.expires_at>NOW() AND c.consumed_at IS NULL LIMIT 1",
            [challengeHash, deviceHash]
          );
          const challenge = rows[0];
          if (!challenge) return sendJson({ error: "This verification code expired or is no longer valid. Sign in again to request a new code." }, 401);
          if (Number(challenge.attempts) >= 5) return sendJson({ error: "Too many incorrect codes. Sign in again to request a new code." }, 429);
          const expectedHash = await digestToken(challengeId + ":" + code + ":" + deviceHash);
          if (expectedHash !== challenge.otp_hash) {
            await sql.query("UPDATE rss_account_ledger_device_otp_challenges SET attempts=attempts+1 WHERE challenge_hash=$1 AND attempts<5", [challengeHash]);
            return sendJson({ error: "The verification code is incorrect. Please check it and try again." }, 401);
          }
          const consumed = await sql.query(
            "UPDATE rss_account_ledger_device_otp_challenges SET consumed_at=NOW() WHERE challenge_hash=$1 AND consumed_at IS NULL AND expires_at>NOW() RETURNING challenge_hash",
            [challengeHash]
          );
          if (!consumed[0]) return sendJson({ error: "This verification code has already been used. Sign in again to continue." }, 401);
          await sql.query(
            "INSERT INTO rss_account_ledger_trusted_devices (staff_id,device_hash,created_at,last_used_at) VALUES ($1,$2,NOW(),NOW()) ON CONFLICT (staff_id,device_hash) DO UPDATE SET created_at=NOW(),last_used_at=NOW()",
            [challenge.staff_id, deviceHash]
          );
          const session = await createStaffSession(sql, challenge);
          await sendLoginNotification({ id: challenge.staff_id, email: challenge.email, fullName: challenge.full_name });
          await sendAdminLoginNotification(sql, { id: challenge.staff_id, email: challenge.email, fullName: challenge.full_name, role: challenge.role }, challenge.owner_customer_id);
          return sendJson(session, 200);
        } catch (error) {
          console.error("Ledger device verification failed:", String(error));
          return sendJson({ error: "Unable to verify this device right now. Please try again." }, 503);
        }
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/forgot-password/lookup") {
        const body = await readBody();
        const email = String(body.identifier || "").trim().toLowerCase();
        if (!email || !email.includes("@")) return sendJson({ error: "Enter your registered email address." }, 400);
        const { response, data } = await callCore("/api/v1/customer-auth/forgot-password", { email, project_key: projectKey });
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
      if (request.method === "POST" && assetPath === "/api/rss-core/forgot-password/verify") {
        const body = await readBody();
        const email = String(body.identifier || "").trim().toLowerCase();
        const code = String(body.code || "").trim();
        if (!email || !email.includes("@")) return sendJson({ error: "Enter your registered email address." }, 400);
        if (!/^\d{6}$/.test(code)) return sendJson({ error: "Enter the six-digit reset code sent to your email." }, 400);
        const verified = await callCore("/api/v1/customer-auth/verify-password-reset", { email, code, project_key: projectKey });
        if (!verified.response.ok) return sendJson(verified.data, verified.response.status);
        if (!verified.data.reset_token) return sendJson({ error: "Password reset verification could not be completed. Request a new code." }, 502);
        return sendJson({ ok: true, resetToken: verified.data.reset_token }, 200);
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/forgot-password/reset") {
        const body = await readBody();
        const email = String(body.identifier || "").trim().toLowerCase();
        const resetToken = String(body.resetToken || "").trim();
        if (!email || !email.includes("@") || resetToken.length < 20) return sendJson({ error: "Verify your email reset code before choosing a new password." }, 400);
        const reset = await callCore("/api/v1/customer-auth/reset-password", {
          email, reset_token: resetToken, new_password: body.newPassword, project_key: projectKey,
        });
        if (!reset.response.ok) return sendJson(reset.data, reset.response.status);
        return sendJson({ ok: true, message: reset.data.message || "Password changed. Sign in with your new password." }, 200);
      }
      if (request.method === "PUT" && assetPath === "/api/rss-core/profile") {
        const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
        if (!token) return sendJson({ error: "Authentication required. Please sign in." }, 401);
        const body = await readBody();
        // Customer authentication sessions are issued by RSS Core, not the
        // Ledger Neon staff-session store. Let RSS Core validate this token
        // and enforce customer/project authorization.
        const profilePayload = {};
        if (body.fullName !== undefined) profilePayload.name = String(body.fullName).trim();
        if (body.email !== undefined) profilePayload.email = String(body.email).trim().toLowerCase();
        if (body.profileImageUrl !== undefined) profilePayload.profile_image_url = body.profileImageUrl;
        if (body.securityQuestion !== undefined) profilePayload.security_question = String(body.securityQuestion);
        if (body.securityAnswer !== undefined) profilePayload.security_answer = String(body.securityAnswer);
        if (body.regenerateRecoveryKey === true) profilePayload.regenerate_recovery_key = true;
        const { response, data } = await callCore("/api/v1/customer-auth/profile", profilePayload, "PUT", token);
        if (!response.ok) return sendJson(data, response.status);
        const user = data.user || data.customer || data;
        const updatedUser = mapUser(user);
        const updatedEmail = String(updatedUser.email || "").trim().toLowerCase();
        if (body.email !== undefined && updatedEmail) {
          const connectionString = dbConnection();
          if (connectionString) {
            try {
              const sql = neon(connectionString);
              await ensureStaffTables(sql);
              const tokenHash = await digestToken(token);
              const newSessionKey = "email:" + updatedEmail;
              await sql.query(
                "UPDATE rss_account_ledger_active_sessions SET user_id=$1,updated_at=NOW() WHERE token_hash=$2",
                [newSessionKey, tokenHash]
              );
            } catch (error) {
              console.error("Ledger owner session-key migration failed:", String(error).slice(0, 200));
              return sendJson({ error: "Profile was updated, but session security could not be synchronized. Please sign in again." }, 503);
            }
          }
        }
        return sendJson({
          user: updatedUser,
          recoveryKey: data.recovery_key || data.recoveryKey || undefined,
        }, 200);
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/resend-verification") {
        const body = await readBody();
        const email = String(body.email || "").trim().toLowerCase();
        if (!email || !email.includes("@")) return sendJson({ error: "Enter a valid email address." }, 400);
        const { response, data } = await callCore("/api/v1/customer-auth/resend-otp", {
          email, project_key: projectKey,
        }, "POST", "", true);
        if (!response.ok && response.status === 404) {
          const legacy = await callCore("/api/v1/customer-auth/resend-verification", {
            email, project_key: projectKey,
          });
          if (!legacy.response.ok) return sendJson(legacy.data, legacy.response.status);
          return sendJson({ ok: true, legacyVerificationLink: true, message: "A verification link has been sent if this account needs verification. Open it, then sign in." }, 200);
        }
        if (!response.ok) return sendJson(data, response.status);
        const verificationCode = data.verification_code || data.verificationCode || data.otp;
        let deliveryChannel = "email_fallback";
        if (verificationCode) {
          const delivery = await deliverRegistrationOtp(email, "", verificationCode, data.whatsapp_phone || "");
          deliveryChannel = delivery.channel;
          if (!delivery.sent) return sendJson({ error: "WhatsApp and email verification delivery both failed. Please try again later." }, 502);
        }
        return sendJson({ ok: true, message: deliveryChannel === "whatsapp" ? "A new verification code was sent to your WhatsApp." : "WhatsApp delivery was unavailable. A new verification code was sent to your email." }, 200);
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/verify-registration") {
        const body = await readBody();
        const email = String(body.email || "").trim().toLowerCase();
        const code = String(body.code || "").trim();
        if (!email || !email.includes("@") || !/^\d{6}$/.test(code)) return sendJson({ error: "Enter the six-digit verification code." }, 400);
        const { response, data } = await callCore("/api/v1/customer-auth/rss-account-ledger/verify-otp", {
          email, otp: code, project_key: projectKey,
        }, "POST", "", true);
        if (!response.ok) return sendJson(data, response.status);
        const verifiedUser = mapUser({
          id: data.customer_id,
          email: data.email || email,
          name: data.display_name || "",
          email_verified: true,
        });
        await sendWelcomeNotification(verifiedUser);
        return sendJson({ ok: true, user: verifiedUser, approvalStatus: data.approval_status || "pending" }, 200);
      }
      if (request.method === "POST" && assetPath === "/api/rss-core/verify-email") {
        const token = (request.headers.get("authorization") || "").replace(/^Bearer\\s+/i, "").trim();
        if (!token) return sendJson({ error: "Authentication required. Please sign in." }, 401);
        const body = await readBody();
        const { response, data } = await callCore("/api/v1/customer-auth/verify-email", {
          code: String(body.code || "").trim(),
        }, "POST", token);
        if (!response.ok) return sendJson(data, response.status);
        const verifiedUser = mapUser(data.user || data.customer || data);
        await sendWelcomeNotification(verifiedUser);
        return sendJson({ user: verifiedUser }, 200);
      }
      if (request.method === "GET" && assetPath === "/api/rss-core/welcome-email") {
        const token = (request.headers.get("authorization") || "").replace(/^Bearer\\s+/i, "").trim();
        if (!token) return sendJson({ error: "Authentication required. Please sign in." }, 401);
        const { response, data } = await callCore("/api/v1/customer-auth/welcome-email", {}, "GET", token);
        if (!response.ok) return sendJson(data, response.status);
        return sendJson(data, 200);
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

export class WorkspaceSyncHub {
  constructor(state) {
    this.state = state;
    this.subscribers = new Set();
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/subscribe" && request.method === "GET") {
      let subscriber;
      let heartbeat;
      const stream = new ReadableStream({
        start: (controller) => {
          subscriber = controller;
          this.subscribers.add(controller);
          controller.enqueue(new TextEncoder().encode("event: ready\ndata: {}\n\n"));
          heartbeat = setInterval(() => {
            try {
              controller.enqueue(new TextEncoder().encode(": keep-alive\n\n"));
            } catch {
              clearInterval(heartbeat);
              this.subscribers.delete(controller);
            }
          }, 20000);
        },
        cancel: () => {
          if (heartbeat) clearInterval(heartbeat);
          if (subscriber) this.subscribers.delete(subscriber);
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-store, no-transform",
          "Connection": "keep-alive",
          "X-Accel-Buffering": "no",
        },
      });
    }

    if (url.pathname === "/publish" && request.method === "POST") {
      const payload = await request.json().catch(() => ({}));
      const message = "event: workspace-updated\ndata: " + JSON.stringify({
        type: "workspace-updated",
        updatedAt: payload.updatedAt || new Date().toISOString(),
        key: payload.key || "workspace",
      }) + "\n\n";
      const encoded = new TextEncoder().encode(message);
      for (const subscriber of [...this.subscribers]) {
        try {
          subscriber.enqueue(encoded);
        } catch {
          this.subscribers.delete(subscriber);
        }
      }
      return Response.json({ ok: true, subscribers: this.subscribers.size });
    }

    return new Response("Not found", { status: 404 });
  }
}
