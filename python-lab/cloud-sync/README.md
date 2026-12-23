# SRADDHAN CS Python Lab — Cloud Sync Extension

This directory is the isolated development area for the JupyterLite cloud-sync extension.

## Current status

Authentication bridge prototype files have been staged in this folder. They are not wired into the portal or JupyterLite, have not been deployed, and have not passed browser security tests. The live portal and Python Laboratory are unchanged.

## Required behavior

1. Keep JupyterLite's browser-local notebook editing and execution.
2. Authenticate the extension with the currently signed-in SRADDHAN CS user.
3. Store user files only under `python-student-workspaces/{auth.uid()}/...`.
4. Use the student's Supabase access token for Storage requests so Storage RLS is enforced.
5. Never embed a Supabase access token, service-role key, or long-lived credential in a URL or static build.
6. On a new device, list and restore only the signed-in student's files.
7. On logout or account switch, stop sync and prevent the previous user's local workspace from being displayed.
8. Keep local edits available if the network is unavailable; show pending/failed sync state.

## Authentication bridge prototype

- `portal-auth-bridge.js` listens for requests only from a Python Lab window that the portal itself opened.
- It checks the exact Python Lab origin and the exact opened window reference.
- It sends the current user's access token to the exact Python Lab origin with `postMessage`; it does not send the refresh token.
- `lab-auth-receiver.js` checks the exact portal origin, opener window, and request ID.
- The token is intended to remain in memory only. It must never be written to localStorage, IndexedDB, notebook metadata, URLs, or logs.

This is a prototype, not a completed security boundary. Before activation, verify the deployed portal and Worker response headers do not sever `window.opener` (for example, through Cross-Origin-Opener-Policy), test popup behavior in supported browsers, and review the bridge for origin, lifecycle, token-expiry, and account-switch handling. If opener-based messaging is unavailable or does not meet the threat model, replace it with a server-validated, short-lived, single-use ticket exchange. Do not put JWTs or tickets in URLs.

## Storage and local-workspace design

- Cloud paths are derived from the verified JWT subject, never from a user-editable field.
- Cloud list/download/upload operations must be checked by Storage RLS.
- Local browser storage must be partitioned by authenticated user, or cleared and rehydrated safely when accounts change.
- Restore must not silently overwrite a newer local notebook. Detect conflicts and preserve both copies until a deterministic resolution is chosen.
- Only notebook and user-created workspace files are sync candidates; generated caches and runtime assets are excluded.

## Implementation sequence

1. Validate the authentication bridge in an isolated test page and browser.
2. Confirm the current JupyterLite/JupyterLab contents-drive API for the pinned versions.
3. Implement a minimal cloud file adapter and sync status indicator.
4. Connect the adapter to JupyterLite's supported contents-drive/service plugin API.
5. Test two separate student accounts, logout/account switching, offline edits, and restore on a second browser/device.
6. Only then consider deployment and portal integration.

## Security acceptance tests

- Student A cannot list, download, overwrite, or delete Student B's files.
- A copied URL or expired/reused handoff cannot authenticate another session.
- No access token or service-role key appears in URLs, static assets, browser logs, or committed files.
- Switching from Student A to Student B never displays A's local notebooks.
- Admin review is implemented separately with an explicit admin policy; it must not weaken student isolation.

## JupyterLite 0.9 integration finding

The pinned build uses JupyterLite 0.9.0. Its documented extension mechanism is JupyterLab prebuilt/federated extensions: install the extension package in the Python build environment (or place its built assets under the JupyterLite `extensions/` directory), then run `jupyter lite build`. A plain JavaScript module in this repository is not automatically loaded by the JupyterLab application.

Therefore the portal handoff receiver must be wrapped in a JupyterLab federated frontend extension and registered as a startup plugin. That plugin will:
- start the opener-based handoff only when the Lab is opened from the portal;
- call the existing `connectStudentSession` flow using the public Supabase URL and publishable key;
- keep the resulting client and verified user ID in memory;
- expose a small authenticated-session service to the future contents-sync adapter.

Do not add a script tag to the generated JupyterLite HTML as a substitute for a federated extension. The extension must be built and included by the pinned JupyterLite build, then tested in a browser. The portal bridge is currently committed on the development branch, but this JupyterLite startup plugin is not yet implemented or active.

The root build workflow already includes `python-lab-cloud-sync` as a build branch. The separate Node authentication tests cover the helper modules only; they do not prove the browser handoff or JupyterLab plugin works.
