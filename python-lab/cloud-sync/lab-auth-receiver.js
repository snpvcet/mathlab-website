/**
 * Python Laboratory side of the SRADDHAN CS auth bridge.
 *
 * DEVELOPMENT ONLY: the token is returned to the caller and must remain in
 * memory. Never persist it in localStorage, IndexedDB, notebook metadata,
 * URLs, or logs.
 *
 * verifyAccessToken must call Supabase Auth getUser(token) and return the
 * verified user object, e.g.:
 *   async (token) => {
 *     const { data, error } = await supabase.auth.getUser(token);
 *     if (error) throw error;
 *     return data.user;
 *   }
 */
export async function requestPortalSession({ verifyAccessToken }) {
  if (typeof verifyAccessToken !== "function") {
    throw new Error("A Supabase access-token verifier is required.");
  }
  if (!window.opener || window.opener.closed) {
    throw new Error("Open the Python Laboratory from the signed-in SRADDHAN CS portal.");
  }

  const raw = await new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID();
    const timeout = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      reject(new Error("Portal authentication handoff timed out. Reopen the Python Laboratory from the portal."));
    }, 15000);

    function onMessage(event) {
      if (event.origin !== "https://mathlab-website.pages.dev") return;
      if (event.source !== window.opener) return;
      if (event.data?.requestId !== requestId) return;

      if (event.data.type === "SRADDHAN_PYLAB_AUTH_ERROR") {
        clearTimeout(timeout);
        window.removeEventListener("message", onMessage);
        reject(new Error(event.data.message || "Portal authentication failed."));
        return;
      }

      if (event.data.type !== "SRADDHAN_PYLAB_AUTH") return;
      if (typeof event.data.accessToken !== "string" || !event.data.accessToken) return;

      clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      resolve({
        accessToken: event.data.accessToken,
        expiresAt: event.data.expiresAt ?? null
      });
    }

    window.addEventListener("message", onMessage);
    window.opener.postMessage({
      type: "SRADDHAN_PYLAB_AUTH_REQUEST",
      requestId
    }, "https://mathlab-website.pages.dev");
  });

  // Never trust a user ID or email sent by the parent window.
  const verifiedUser = await verifyAccessToken(raw.accessToken);
  if (!verifiedUser?.id) {
    throw new Error("Supabase did not verify the Python Lab user session.");
  }

  return {
    accessToken: raw.accessToken,
    expiresAt: raw.expiresAt,
    user: { id: verifiedUser.id }
  };
}
