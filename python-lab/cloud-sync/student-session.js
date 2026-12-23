import { requestPortalSession } from "./lab-auth-receiver.js";
import { createStudentSupabaseClient } from "./supabase-session.js";

/**
 * Complete the Python Lab's in-memory student session handshake.
 *
 * Pass the already-installed supabase-js createClient function and the
 * project's public URL/key from the JupyterLite build configuration.
 * Do not pass a service-role/secret key.
 */
export async function connectStudentSession({
  createClient,
  supabaseUrl,
  publishableKey
}) {
  const handoff = await requestPortalSession({
    verifyAccessToken: async (accessToken) => {
      const { client, user } = await createStudentSupabaseClient({
        createClient,
        supabaseUrl,
        publishableKey,
        accessToken
      });
      return { id: user.id, client };
    }
  });

  // Recreate the client only once more after the handoff verifier has already
  // authenticated the token. This keeps the public API simple for callers.
  const session = await createStudentSupabaseClient({
    createClient,
    supabaseUrl,
    publishableKey,
    accessToken: handoff.accessToken
  });

  return Object.freeze({
    client: session.client,
    user: session.user,
    expiresAt: handoff.expiresAt
  });
}
