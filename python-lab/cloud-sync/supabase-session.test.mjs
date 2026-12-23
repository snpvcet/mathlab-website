import test from "node:test";
import assert from "node:assert/strict";
import { createStudentSupabaseClient } from "./supabase-session.js";

function mockCreateClient(userIdByToken, captured = {}) {
  return (url, key, options) => {
    captured.url = url;
    captured.key = key;
    captured.options = options;
    return {
      auth: {
        async getUser(token) {
          captured.verifiedToken = token;
          const userId = userIdByToken[token];
          if (!userId) return { data: { user: null }, error: new Error("Invalid token") };
          return { data: { user: { id: userId } }, error: null };
        }
      }
    };
  };
}

test("creates a non-persistent client and verifies the supplied student token", async () => {
  const captured = {};
  const result = await createStudentSupabaseClient({
    createClient: mockCreateClient({ "student-a-token": "student-a-id" }, captured),
    supabaseUrl: "https://example.supabase.co",
    publishableKey: "sb_publishable_test_only",
    accessToken: "student-a-token"
  });

  assert.equal(result.user.id, "student-a-id");
  assert.equal(captured.verifiedToken, "student-a-token");
  assert.equal(captured.options.auth.persistSession, false);
  assert.equal(captured.options.auth.autoRefreshToken, false);
  assert.equal(captured.options.global.headers.Authorization, "Bearer student-a-token");
});

test("separate student tokens resolve to separate verified identities", async () => {
  const createClient = mockCreateClient({
    "student-a-token": "student-a-id",
    "student-b-token": "student-b-id"
  });

  const [studentA, studentB] = await Promise.all([
    createStudentSupabaseClient({
      createClient,
      supabaseUrl: "https://example.supabase.co",
      publishableKey: "sb_publishable_test_only",
      accessToken: "student-a-token"
    }),
    createStudentSupabaseClient({
      createClient,
      supabaseUrl: "https://example.supabase.co",
      publishableKey: "sb_publishable_test_only",
      accessToken: "student-b-token"
    })
  ]);

  assert.equal(studentA.user.id, "student-a-id");
  assert.equal(studentB.user.id, "student-b-id");
  assert.notEqual(studentA.user.id, studentB.user.id);
});

test("rejects invalid or missing authentication", async () => {
  await assert.rejects(
    createStudentSupabaseClient({
      createClient: mockCreateClient({}),
      supabaseUrl: "https://example.supabase.co",
      publishableKey: "sb_publishable_test_only",
      accessToken: "invalid-token"
    }),
    /could not verify this student session/
  );
});
