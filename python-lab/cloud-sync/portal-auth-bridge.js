/**
 * SRADDHAN CS portal -> Python Laboratory authentication bridge.
 * Development branch only. The portal must explicitly load this module.
 */
export function installPythonLabAuthBridge({ supabaseClient }) {
  const LAB_ORIGIN = "https://sraddhan-python-lab-staging.snpvcet.workers.dev";
  const openedLabs = new Map();

  if (!supabaseClient?.auth?.getSession || !supabaseClient?.auth?.onAuthStateChange) {
    throw new Error("A valid Supabase client is required for the Python Lab handoff.");
  }

  function send(labWindow, message) {
    try {
      if (labWindow && !labWindow.closed) labWindow.postMessage(message, LAB_ORIGIN);
      else openedLabs.delete(labWindow);
    } catch {
      openedLabs.delete(labWindow);
    }
  }

  document.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest('a[href*="sraddhan-python-lab-staging.snpvcet.workers.dev"]');
    if (!link) return;

    const targetUrl = new URL(link.href, window.location.href);
    if (targetUrl.origin !== LAB_ORIGIN) return;

    event.preventDefault();
    const labWindow = window.open(targetUrl.href, "_blank");
    if (!labWindow) {
      window.alert("Please allow pop-ups for SRADDHAN CS to open the Python Laboratory.");
      return;
    }
    // Register the popup before awaiting Supabase so its first auth request
    // cannot race ahead of the parent-window allow-list.
    openedLabs.set(labWindow, null);

    const { data, error } = await supabaseClient.auth.getSession();
    const session = data?.session;
    if (error || !session?.access_token || !session.user?.id) {
      send(labWindow, {
        type: "SRADDHAN_PYLAB_AUTH_ERROR",
        requestId: "initial",
        message: "Please sign in to the SRADDHAN CS portal first."
      });
      return;
    }
    openedLabs.set(labWindow, session.user.id);
  }, true);

  window.addEventListener("message", async (event) => {
    if (event.origin !== LAB_ORIGIN || !event.source || !openedLabs.has(event.source)) return;
    if (event.data?.type !== "SRADDHAN_PYLAB_AUTH_REQUEST") return;

    const requestId = event.data.requestId;
    if (typeof requestId !== "string" || requestId.length < 16 || requestId.length > 100) return;

    const { data, error } = await supabaseClient.auth.getSession();
    const session = data?.session;
    if (error || !session?.access_token || !session.user?.id) {
      send(event.source, {
        type: "SRADDHAN_PYLAB_AUTH_ERROR",
        requestId,
        message: "Please sign in to the SRADDHAN CS portal first."
      });
      return;
    }

    openedLabs.set(event.source, session.user.id);
    send(event.source, {
      type: "SRADDHAN_PYLAB_AUTH",
      requestId,
      accessToken: session.access_token,
      expiresAt: session.expires_at ?? null
    });
  });

  // Lock every open Lab immediately when the portal signs out or switches users.
  supabaseClient.auth.onAuthStateChange((event, session) => {
    for (const [labWindow, originalUserId] of openedLabs.entries()) {
      if (labWindow.closed) {
        openedLabs.delete(labWindow);
        continue;
      }
      if (!originalUserId) continue;
      if (event === "SIGNED_OUT" || !session?.user?.id || session.user.id !== originalUserId) {
        send(labWindow, { type: "SRADDHAN_PYLAB_LOCK" });
      } else if (event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        send(labWindow, {
          type: "SRADDHAN_PYLAB_AUTH_UPDATE",
          accessToken: session.access_token,
          expiresAt: session.expires_at ?? null
        });
      }
    }
  });

  window.addEventListener("pagehide", () => {
    for (const labWindow of openedLabs.keys()) send(labWindow, { type: "SRADDHAN_PYLAB_LOCK" });
    openedLabs.clear();
  });
}
