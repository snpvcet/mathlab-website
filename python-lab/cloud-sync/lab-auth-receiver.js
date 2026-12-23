/**
 * Python Laboratory side of the SRADDHAN CS auth bridge.
 *
 * DEVELOPMENT ONLY: keep the access token in memory. Do not write it to
 * localStorage, IndexedDB, notebook metadata, URLs, or console logs.
 */
export function requestPortalSession() {
  return new Promise((resolve, reject) => {
    if (!window.opener || window.opener.closed) {
      reject(new Error("Open the Python Laboratory from the signed-in SRADDHAN CS portal."));
      return;
    }

    const requestId = crypto.randomUUID();
    const timeout = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      reject(new Error("Portal authentication handoff timed out. Reopen the Python Laboratory from the portal."));
    }, 15000);

    function onMessage(event) {
      if (event.origin !== "https://mathlab-website.pages.dev") return;
      if (event.source !== window.opener) return;
      if (!event.data || event.data.requestId !== requestId) return;

      if (event.data.type === "SRADDHAN_PYLAB_AUTH_ERROR") {
        clearTimeout(timeout);
        window.removeEventListener("message", onMessage);
        reject(new Error(event.data.message || "Portal authentication failed."));
        return;
      }

      if (event.data.type !== "SRADDHAN_PYLAB_AUTH") return;
      if (typeof event.data.accessToken !== "string" || !event.data.accessToken) return;
      if (!event.data.user || typeof event.data.user.id !== "string") return;

      clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      resolve({
        accessToken: event.data.accessToken,
        expiresAt: event.data.expiresAt,
        user: event.data.user
      });
    }

    window.addEventListener("message", onMessage);
    window.opener.postMessage({
      type: "SRADDHAN_PYLAB_AUTH_REQUEST",
      requestId
    }, "https://mathlab-website.pages.dev");
  });
}
