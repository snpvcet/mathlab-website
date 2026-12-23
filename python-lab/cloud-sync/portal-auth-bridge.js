/**
 * SRADDHAN CS portal -> Python Laboratory authentication bridge.
 *
 * DEVELOPMENT ONLY: this file is not loaded by the live portal.
 * Call installPythonLabAuthBridge({ supabaseClient }) after creating the
 * portal's Supabase client.
 */
export function installPythonLabAuthBridge({ supabaseClient }) {
  const LAB_ORIGIN = "https://sraddhan-python-lab.snpvcet.workers.dev";
  const openedLabs = new WeakSet();

  if (!supabaseClient?.auth?.getSession) {
    throw new Error("A valid Supabase client is required for the Python Lab handoff.");
  }

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const link = target.closest('a[href*="sraddhan-python-lab.snpvcet.workers.dev"]');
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
    if (event.data?.type !== "SRADDHAN_PYLAB_AUTH_REQUEST") return;

    const requestId = event.data.requestId;
    if (typeof requestId !== "string" || requestId.length < 16 || requestId.length > 100) return;

    const { data, error } = await supabaseClient.auth.getSession();
    const accessToken = data?.session?.access_token;

    if (error || !accessToken) {
      event.source.postMessage({
        type: "SRADDHAN_PYLAB_AUTH_ERROR",
        requestId,
        message: "Please sign in to the SRADDHAN CS portal first."
      }, LAB_ORIGIN);
      return;
    }

    // Send only the current access token. Never send refresh_token or profile data.
    event.source.postMessage({
      type: "SRADDHAN_PYLAB_AUTH",
      requestId,
      accessToken,
      expiresAt: data.session.expires_at ?? null
    }, LAB_ORIGIN);
  });
}
