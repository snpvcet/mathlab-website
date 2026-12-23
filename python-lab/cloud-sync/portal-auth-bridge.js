/**
 * SRADDHAN CS portal -> Python Laboratory authentication bridge.
 *
 * DEVELOPMENT ONLY: this file is not yet loaded by the live portal.
 * Call installPythonLabAuthBridge({ supabaseClient }) from the portal after
 * creating its Supabase client.
 */
export function installPythonLabAuthBridge({ supabaseClient }) {
  const LAB_ORIGIN = "https://sraddhan-python-lab.snpvcet.workers.dev";
  const LAB_URL = LAB_ORIGIN + "/lab/";
  const openedLabs = new WeakSet();

  if (!supabaseClient) {
    throw new Error("Supabase client is required for the Python Lab handoff.");
  }

  // Intercept only Python Lab links. Keep the exact expected window reference.
  document.addEventListener("click", (event) => {
    const link = event.target.closest(
      'a[href*="sraddhan-python-lab.snpvcet.workers.dev"]'
    );
    if (!link) return;

    const targetUrl = new URL(link.href, window.location.href);
    if (targetUrl.origin !== LAB_ORIGIN) return;

    event.preventDefault();
    const labWindow = window.open(targetUrl.href, "_blank");
    if (!labWindow) {
      window.alert("Please allow pop-ups for SRADDHAN CS to open the Python Laboratory.");
      return;
    }
    openedLabs.add(labWindow);
  }, true);

  window.addEventListener("message", async (event) => {
    if (event.origin !== LAB_ORIGIN) return;
    if (!event.source || !openedLabs.has(event.source)) return;
    if (!event.data || event.data.type !== "SRADDHAN_PYLAB_AUTH_REQUEST") return;

    // A request id is echoed so the lab can reject stale/unrelated responses.
    const requestId = event.data.requestId;
    if (typeof requestId !== "string" || requestId.length > 100) return;

    const { data, error } = await supabaseClient.auth.getSession();
    if (error || !data.session?.access_token) {
      event.source.postMessage({
        type: "SRADDHAN_PYLAB_AUTH_ERROR",
        requestId,
        message: "Please sign in to the SRADDHAN CS portal first."
      }, LAB_ORIGIN);
      return;
    }

    // Send only the short-lived access token. Never send refresh_token.
    event.source.postMessage({
      type: "SRADDHAN_PYLAB_AUTH",
      requestId,
      accessToken: data.session.access_token,
      expiresAt: data.session.expires_at,
      user: {
        id: data.session.user.id,
        email: data.session.user.email ?? null
      }
    }, LAB_ORIGIN);
  });
}
