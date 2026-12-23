/**
 * Create a short-lived, in-memory Supabase client for the authenticated
 * Python Laboratory student.
 *
 * The caller must supply the project's publishable key at runtime.
 * Never use a service_role/secret key here.
 *
 * This module deliberately does not persist the session or refresh token.
 * The bridge must be re-run after the access token expires.
 */
export async function createStudentSupabaseClient({
  createClient,
  supabaseUrl,
  publishableKey,
  accessToken
}) {
  if (typeof createClient !== "function") {
    throw new Error("Supabase createClient function is required.");
  }
  if (!supabaseUrl || !publishableKey || !accessToken) {
    throw new Error("Supabase URL, publishable key, and student access token are required.");
  }

  const client = createClient(supabaseUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  });

  // Verify the bearer token with Supabase Auth. Never accept a student ID
  // supplied by the portal or from browser storage.
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data?.user?.id) {
    throw new Error("The Python Laboratory could not verify this student session.");
  }

  return Object.freeze({
    client,
    user: Object.freeze({ id: data.user.id }),
    expiresAt: null
  });
}
