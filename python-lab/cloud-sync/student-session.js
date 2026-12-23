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
  let verifiedSession;

  const handoff = await requestPortalSession({
    verifyAccessToken: async (accessToken) => {
      verifiedSession = await createStudentSupabaseClient({
        createClient,
        supabaseUrl,
        publishableKey,
        accessToken
      });
      return verifiedSession.user;
    }
  });

  if (!verifiedSession?.client || verifiedSession.user.id !== handoff.user.id) {
    throw new Error("The verified Python Laboratory session could not be established.");
  }

  return Object.freeze({
    client: verifiedSession.client,
    user: verifiedSession.user,
    expiresAt: handoff.expiresAt
  });
}
