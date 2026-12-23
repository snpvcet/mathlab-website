# SRADDHAN CS Python Lab authentication extension

This is a JupyterLab 4.7 prebuilt/federated extension included in the JupyterLite build.

## Build

From this directory:

```bash
npm install
npm run build
```

The build output is written to `labextension/`. The repository GitHub Actions build copies that output to the JupyterLite `extensions/@sraddhancs/python-lab-auth/` directory before running `jupyter lite build`.

## Authentication behavior

- The startup plugin requests a short-lived portal handoff from the exact portal origin.
- It validates the access token with the Supabase Auth user endpoint.
- It exposes the verified user ID and an in-memory access-token getter through the JupyterLab token service `IStudentSession`.
- It does not persist tokens or use a service-role key.

## Current limitations

This extension is an authentication foundation only. It does not yet replace JupyterLite's ContentsManager, partition IndexedDB notebooks by user, sync files to Supabase Storage, clear a previous user's local workspace, or implement admin review. Those controls must be implemented and browser-tested before enabling student accounts on shared devices.
