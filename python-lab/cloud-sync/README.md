# SRADDHAN CS Python Lab — Cloud Sync Extension

This directory is the isolated development area for the JupyterLite cloud-sync extension.

## Current status

Design and integration preparation only. No cloud-sync extension is active yet, and the live Python Laboratory is unchanged.

## Required behavior

1. Keep JupyterLite's browser-local notebook editing and execution.
2. Authenticate the extension with the currently signed-in SRADDHAN CS user.
3. Store user files only under `python-student-workspaces/{auth.uid()}/...`.
4. Use the student's Supabase access token for Storage requests so Storage RLS is enforced.
5. Never embed a Supabase access token, service-role key, or long-lived credential in a URL or static build.
6. On a new device, list and restore only the signed-in student's files.
7. On logout or account switch, stop sync and prevent the previous user's local workspace from being displayed.
8. Keep local edits available if the network is unavailable; show pending/failed sync state.

## Authentication handoff decision

The portal and JupyterLite are on different origins. The extension must not read the portal's localStorage or accept an identity supplied by a URL parameter.

Before implementation, add a short-lived, single-use handoff ticket issued by a Supabase Edge Function after validating the portal's current authenticated session. Exchange that ticket server-side for a narrowly scoped session handoff, then keep the resulting user access token in memory only. The service-role key, if required by the ticket issuer, must remain an Edge Function secret.

Do not implement a raw JWT in a query string or fragment. Do not trust a student ID sent by the browser.

## Storage and local-workspace design

- Cloud paths are derived from the verified JWT subject, never from a user-editable field.
- Cloud list/download/upload operations must be checked by Storage RLS.
- Local browser storage must be partitioned by authenticated user, or cleared and rehydrated safely when accounts change.
- Restore must not silently overwrite a newer local notebook. Detect conflicts and preserve both copies until a deterministic resolution is chosen.
- Only notebook and user-created workspace files are sync candidates; generated caches and runtime assets are excluded.

## Implementation sequence

1. Confirm the current JupyterLite/JupyterLab contents-drive API for the pinned versions.
2. Implement and test the one-time authentication handoff.
3. Implement a minimal cloud file adapter and sync status indicator.
4. Connect the adapter to JupyterLite's supported contents-drive/service plugin API.
5. Test two separate student accounts, logout/account switching, offline edits, and restore on a second browser/device.
6. Only then consider deployment and portal integration.

## Security acceptance tests

- Student A cannot list, download, overwrite, or delete Student B's files.
- A copied URL or expired/reused handoff ticket cannot authenticate another session.
- No access token or service-role key appears in URLs, static assets, browser logs, or committed files.
- Switching from Student A to Student B never displays A's local notebooks.
- Admin review is implemented separately with an explicit admin policy; it must not weaken student isolation.
