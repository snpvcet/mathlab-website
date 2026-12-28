/**
 * SRADDHAN CS pre-boot authentication gate for JupyterLite.
 * This runs before config-utils.js and before the JupyterLab bundle.
 * It verifies the portal token with Supabase, then namespaces all JupyterLite
 * browser stores by the verified Auth user UUID.
 */
(() => {
  const PORTAL_ORIGIN = "https://python-lab-cloud-sync.mathlab-website.pages.dev";
  const LAB_ORIGIN = "https://sraddhan-python-lab-staging.snpvcet.workers.dev";
  const SUPABASE_URL = "https://qcdupdeduabzwnpukhaj.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_TUj7Rsxjywqlg1MFiBYfpA_RuTH_aq0";
  const nativeFetch = window.fetch.bind(window);
  let context = null;
  let expiryTimer = null;

  function showGate(message) {
    const render = () => {
      document.body.innerHTML = "";
      const panel = document.createElement("main");
      panel.style.cssText = "max-width:640px;margin:12vh auto;padding:32px;font:16px/1.6 system-ui;color:#102a43;background:#f3f8fc;border:1px solid #c7d9e8;border-radius:16px";
      const heading = document.createElement("h1");
      heading.textContent = "SRADDHAN CS Python Laboratory";
      const detail = document.createElement("p");
      detail.textContent = message;
      const hint = document.createElement("p");
      hint.textContent = "Return to the SRADDHAN CS portal, sign in, and open the Python Laboratory again.";
      panel.append(heading, detail, hint);
      document.body.append(panel);
    };
    if (document.body) render();
    else document.addEventListener("DOMContentLoaded", render, { once: true });
  }

  function lock(message) {
    context = null;
    window.__SRADDHAN_AUTH_CONTEXT__ = null;
    if (expiryTimer !== null) window.clearTimeout(expiryTimer);
    // A full document reload terminates the active JupyterLab UI and its
    // Pyodide workers. The locked query prevents automatic re-authentication.
    const lockedUrl = new URL("/lab/", LAB_ORIGIN);
    lockedUrl.searchParams.set("locked", "1");
    window.location.replace(lockedUrl.href);
  }

  async function verifyToken(accessToken, expiresAt) {
    if (typeof accessToken !== "string" || accessToken.length < 20) {
      throw new Error("The portal did not provide a valid sign-in session.");
    }
    if (typeof expiresAt === "number" && expiresAt * 1000 <= Date.now()) {
      throw new Error("Your portal session has expired. Sign in again.");
    }
    const response = await nativeFetch(SUPABASE_URL + "/auth/v1/user", {
      method: "GET",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: "Bearer " + accessToken
      },
      cache: "no-store",
      credentials: "omit"
    });
    if (!response.ok) throw new Error("Supabase could not verify your portal session.");
    const user = await response.json();
    if (!user || typeof user.id !== "string" || !user.id) {
      throw new Error("Supabase returned no verified student identity.");
    }
    return Object.freeze({ userId: user.id, accessToken, expiresAt: expiresAt || null });
  }

  function setContext(next) {
    context = next;
    window.__SRADDHAN_AUTH_CONTEXT__ = Object.freeze({
      get userId() { return context && context.userId; },
      get expiresAt() { return context && context.expiresAt; },
      getAccessToken() {
        if (!context) throw new Error("Student workspace is locked.");
        if (context.expiresAt && context.expiresAt * 1000 <= Date.now()) {
          lock("Your student session expired. Reopen the Python Laboratory from the portal.");
          throw new Error("Student session expired.");
        }
        return context.accessToken;
      }
    });
    if (expiryTimer !== null) window.clearTimeout(expiryTimer);
    if (next.expiresAt) {
      const remaining = next.expiresAt * 1000 - Date.now();
      expiryTimer = window.setTimeout(
        () => lock("Your student session expired. Reopen the Python Laboratory from the portal."),
        Math.max(0, Math.min(remaining, 2147483000))
      );
    }
  }

  function requestPortalToken() {
    if (!window.opener || window.opener.closed) {
      return Promise.reject(new Error("Open this laboratory from the signed-in SRADDHAN CS portal."));
    }
    return new Promise((resolve, reject) => {
      const requestId = crypto.randomUUID();
      const timeout = window.setTimeout(() => {
        window.removeEventListener("message", onMessage);
        reject(new Error("Portal sign-in timed out. Reopen the laboratory from the portal."));
      }, 20000);
      function onMessage(event) {
        if (event.origin !== PORTAL_ORIGIN || event.source !== window.opener) return;
        if (event.data?.requestId !== requestId) return;
        if (event.data.type === "SRADDHAN_PYLAB_AUTH_ERROR") {
          window.clearTimeout(timeout);
          window.removeEventListener("message", onMessage);
          reject(new Error("The portal did not provide an authenticated student session."));
          return;
        }
        if (event.data.type !== "SRADDHAN_PYLAB_AUTH") return;
        window.clearTimeout(timeout);
        window.removeEventListener("message", onMessage);
        resolve({ accessToken: event.data.accessToken, expiresAt: event.data.expiresAt ?? null });
      }
      window.addEventListener("message", onMessage);
      window.opener.postMessage({ type: "SRADDHAN_PYLAB_AUTH_REQUEST", requestId }, PORTAL_ORIGIN);
    });
  }

  window.addEventListener("message", async (event) => {
    if (event.origin !== PORTAL_ORIGIN || event.source !== window.opener) return;
    if (event.data?.type === "SRADDHAN_PYLAB_LOCK") {
      lock("Your portal account was signed out or changed. This workspace is now locked.");
      return;
    }
    if (event.data?.type === "SRADDHAN_PYLAB_AUTH_UPDATE") {
      try {
        const updated = await verifyToken(event.data.accessToken, event.data.expiresAt ?? null);
        if (!context || updated.userId !== context.userId) {
          lock("The portal account changed. Reopen the laboratory from the correct student account.");
          return;
        }
        setContext(updated);
      } catch {
        lock("Your portal session could not be refreshed. Reopen the laboratory from the portal.");
      }
    }
  });

  // JupyterLite 0.9 loads both jupyter-lite.json and the current app's
  // index.html while composing configuration. Rewrite BOTH responses after
  // the Supabase identity has been verified, so the per-user names win in the
  // final merged configuration before JupyterLab initializes.
  let namespacePrepared = false;

  function applyStudentNamespace(config) {
    if (!context?.userId) throw new Error("No verified student identity for storage isolation.");
    const suffix = context.userId;
    const data = config["jupyter-config-data"] || (config["jupyter-config-data"] = {});
    data.contentsStorageName = "SRADDHAN CS Contents - " + suffix;
    data.workspacesStorageName = "SRADDHAN CS Workspaces - " + suffix;
    data.settingsStorageName = "SRADDHAN CS Settings - " + suffix;
    return config;
  }

  window.__SRADDHAN_PREPARE_STORAGE__ = async () => {
    if (!context?.userId) throw new Error("Student identity is not verified.");
    namespacePrepared = true;
    console.info("SRADDHAN CS: per-student JupyterLite storage namespace prepared.");
    return true;
  };

  window.fetch = async (input, init) => {
    const response = await nativeFetch(input, init);
    if (!namespacePrepared || !context?.userId) return response;

    const rawUrl = typeof input === "string"
      ? input
      : input instanceof Request
        ? input.url
        : String(input);
    const url = new URL(rawUrl, location.href);
    const isLiteConfig = url.pathname.endsWith("/jupyter-lite.json");
    const isLabPage = /\/lab\/(?:index\.html)?$/.test(url.pathname);
    if (!isLiteConfig && !isLabPage) return response;

    try {
      const headers = new Headers(response.headers);
      headers.delete("content-length");
      headers.delete("content-encoding");
      headers.delete("etag");

      if (isLiteConfig) {
        const config = applyStudentNamespace(await response.clone().json());
        return new Response(JSON.stringify(config), {
          status: response.status,
          statusText: response.statusText,
          headers
        });
      }

      const html = await response.clone().text();
      const scriptPattern = /(<script\\b[^>]*\\bid=["']jupyter-config-data["'][^>]*>)([\\s\\S]*?)(<\\/script>)/i;
      const match = html.match(scriptPattern);
      if (!match) throw new Error("JupyterLite page configuration script was not found.");
      const pageConfig = applyStudentNamespace(JSON.parse(match[2]));
      const rewritten = html.replace(scriptPattern, (_whole, open, _body, close) =>
        open + "\\n" + JSON.stringify(pageConfig) + "\\n    " + close
      );
      return new Response(rewritten, {
        status: response.status,
        statusText: response.statusText,
        headers
      });
    } catch (error) {
      console.error("SRADDHAN CS: could not apply per-student storage namespace:", error);
      throw error;
    }
  };

  window.__SRADDHAN_AUTH_READY__ = (async () => {
    try {
      if (new URLSearchParams(window.location.search).get("locked") === "1") {
        showGate("This laboratory session was closed. Reopen it from the SRADDHAN CS portal.");
        throw new Error("Student workspace is locked.");
      }
      const handoff = await requestPortalToken();
      const verified = await verifyToken(handoff.accessToken, handoff.expiresAt);
      setContext(verified);
      return true;
    } catch (error) {
      showGate(error instanceof Error ? error.message : "Student authentication failed.");
      throw error;
    }
  })();

  window.addEventListener("pagehide", () => {
    // Closing or navigating away from the portal child should not preserve an
    // active in-memory session in a discarded document.
    if (expiryTimer !== null) window.clearTimeout(expiryTimer);
  });
})();
