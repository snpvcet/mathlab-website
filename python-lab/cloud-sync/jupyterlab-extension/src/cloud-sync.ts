import { JupyterFrontEnd, JupyterFrontEndPlugin } from '@jupyterlab/application';
import { ICommandPalette } from '@jupyterlab/apputils';
import { Contents } from '@jupyterlab/services';
import { IStudentSession } from './student-session-token';

const SUPABASE_URL = 'https://qcdupdeduabzwnpukhaj.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_TUj7Rsxjywqlg1MFiBYfpA_RuTH_aq0';
const WORKSPACE_BUCKET = 'python-student-workspaces';

function storageRequest(session: IStudentSession, endpoint: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('apikey', SUPABASE_PUBLISHABLE_KEY);
  headers.set('Authorization', `Bearer ${session.getAccessToken()}`);
  if (init.body && !(init.body instanceof Blob) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(`${SUPABASE_URL}/storage/v1${endpoint}`, {
    ...init,
    headers,
    credentials: 'omit',
    cache: 'no-store'
  });
}

async function storageJson<T>(session: IStudentSession, endpoint: string, init: RequestInit = {}): Promise<T> {
  const response = await storageRequest(session, endpoint, init);
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Private workspace storage failed (${response.status}): ${detail.slice(0, 500)}`);
  }
  return (await response.json()) as T;
}

function objectPath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

function safePath(path: string): string {
  const cleaned = path.replace(/^\/+/, '').split('/').filter(Boolean);
  if (!cleaned.length || cleaned.some(part => part === '.' || part === '..')) {
    throw new Error('Invalid notebook path.');
  }
  return cleaned.join('/');
}

function encodeFile(model: Contents.IModel): { body: Blob; contentType: string } {
  const content = model.content;
  if (model.format === 'base64' && typeof content === 'string') {
    const binary = atob(content);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return { body: new Blob([bytes], { type: 'application/octet-stream' }), contentType: 'application/octet-stream' };
  }
  const serialized = typeof content === 'string' ? content : JSON.stringify(content ?? null);
  const contentType = model.type === 'notebook'
    ? 'application/x-ipynb+json'
    : 'text/plain;charset=utf-8';
  return { body: new Blob([serialized], { type: contentType }), contentType };
}

async function uploadOne(
  session: IStudentSession,
  userId: string,
  contents: Contents.IManager,
  path: string
): Promise<void> {
  const localPath = safePath(path);
  const model = await contents.get(localPath, { content: true });
  if (model.type === 'directory') return;
  const { body, contentType } = encodeFile(model);
  const remotePath = `${userId}/${localPath}`;
  const response = await storageRequest(session, `/object/${WORKSPACE_BUCKET}/${objectPath(remotePath)}`, {
    method: 'POST',
    headers: {
      'Content-Type': contentType,
      'x-upsert': 'true',
      'cache-control': 'max-age=0'
    },
    body
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Workspace upload failed (${response.status}): ${detail.slice(0, 500)}`);
  }
}

async function deleteOne(session: IStudentSession, userId: string, path: string): Promise<void> {
  const remotePath = `${userId}/${safePath(path)}`;
  await storageJson(session, `/object/${WORKSPACE_BUCKET}`, {
    method: 'DELETE',
    body: JSON.stringify({ prefixes: [remotePath] })
  });
}

async function listRemoteFiles(
  session: IStudentSession,
  prefix: string,
  collected: string[] = []
): Promise<string[]> {
  const data = await storageJson<Array<{ name: string; id: string | null }>>(
    session,
    `/object/list/${WORKSPACE_BUCKET}`,
    {
      method: 'POST',
      body: JSON.stringify({
        prefix,
        limit: 1000,
        offset: 0,
        sortBy: { column: 'name', order: 'asc' }
      })
    }
  );
  for (const item of data ?? []) {
    if (!item.name || item.name === '.' || item.name === '..') continue;
    const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id === null) {
      await listRemoteFiles(session, fullPath, collected);
    } else {
      collected.push(fullPath);
    }
  }
  return collected;
}

async function ensureLocalDirectory(contents: Contents.IManager, path: string): Promise<void> {
  if (!path) return;
  try {
    const existing = await contents.get(path, { content: false });
    if (existing.type !== 'directory') throw new Error(`Cannot restore folder over file: ${path}`);
  } catch {
    const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    await ensureLocalDirectory(contents, parent);
    await contents.save(path, { type: 'directory' });
  }
}

async function restoreOne(
  session: IStudentSession,
  contents: Contents.IManager,
  remotePath: string
): Promise<boolean> {
  const slash = remotePath.indexOf('/');
  if (slash < 1) return false;
  const localPath = safePath(remotePath.slice(slash + 1));

  try {
    await contents.get(localPath, { content: false });
    return false; // Never overwrite a student's existing local work automatically.
  } catch {
    // File is absent locally; restore from the authenticated private bucket.
  }

  const parent = localPath.includes('/') ? localPath.slice(0, localPath.lastIndexOf('/')) : '';
  await ensureLocalDirectory(contents, parent);

  const response = await storageRequest(
    session,
    `/object/authenticated/${WORKSPACE_BUCKET}/${objectPath(remotePath)}`
  );
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Workspace download failed (${response.status}): ${detail.slice(0, 500)}`);
  }
  const blob = await response.blob();
  const extension = localPath.toLowerCase().split('.').pop() || '';
  if (extension === 'ipynb') {
    const notebook = JSON.parse(await blob.text());
    await contents.save(localPath, { type: 'notebook', format: 'json', content: notebook });
  } else if (['png', 'jpg', 'jpeg', 'gif', 'pdf', 'zip', 'xlsx', 'docx'].includes(extension)) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    await contents.save(localPath, { type: 'file', format: 'base64', content: btoa(binary) });
  } else {
    await contents.save(localPath, { type: 'file', format: 'text', content: await blob.text() });
  }
  return true;
}

async function restoreWorkspace(
  session: IStudentSession,
  userId: string,
  contents: Contents.IManager
): Promise<number> {
  const remotePaths = await listRemoteFiles(session, userId);
  let restored = 0;
  for (const path of remotePaths) {
    if (await restoreOne(session, contents, path)) restored++;
  }
  return restored;
}

async function backupWorkspace(
  session: IStudentSession,
  userId: string,
  contents: Contents.IManager
): Promise<number> {
  let uploaded = 0;
  async function visit(directory: string): Promise<void> {
    const model = await contents.get(directory, { content: true });
    if (model.type !== 'directory' || !Array.isArray(model.content)) return;
    for (const item of model.content as Array<{ name?: string; type?: string }>) {
      if (!item.name || item.name.startsWith('.')) continue;
      const child = directory ? `${directory}/${item.name}` : item.name;
      if (item.type === 'directory') await visit(child);
      else {
        await uploadOne(session, userId, contents, child);
        uploaded++;
      }
    }
  }
  await visit('');
  return uploaded;
}

const plugin: JupyterFrontEndPlugin<void> = {
  id: '@sraddhancs/python-lab-auth:cloud-sync',
  autoStart: true,
  requires: [IStudentSession, ICommandPalette],
  activate: async (
    app: JupyterFrontEnd,
    session: IStudentSession,
    palette: ICommandPalette
  ): Promise<void> => {
    if (!session.authenticated || !session.userId) {
      console.warn('SRADDHAN CS cloud workspace is disabled: no verified student session.');
      return;
    }

    const contents = app.serviceManager.contents;
    let restoring = true;
    const pending = new Map<string, ReturnType<typeof setTimeout>>();

    const backupCommand = 'sraddhancs:backup-private-workspace';
    const restoreCommand = 'sraddhancs:restore-private-workspace';

    app.commands.addCommand(backupCommand, {
      label: 'SRADDHAN CS: Back up my Python Lab to private cloud storage',
      execute: async () => {
        const count = await backupWorkspace(session, session.userId!, contents);
        console.info(`SRADDHAN CS: backed up ${count} workspace files.`);
        return count;
      }
    });

    app.commands.addCommand(restoreCommand, {
      label: 'SRADDHAN CS: Restore missing files from my private cloud backup',
      execute: async () => {
        restoring = true;
        try {
          const count = await restoreWorkspace(session, session.userId!, contents);
          console.info(`SRADDHAN CS: restored ${count} missing workspace files.`);
          return count;
        } finally {
          restoring = false;
        }
      }
    });

    palette.addItem({ command: backupCommand, category: 'SRADDHAN CS' });
    palette.addItem({ command: restoreCommand, category: 'SRADDHAN CS' });

    // Do not block JupyterLab plugin activation on app.restored.
    // Waiting here can deadlock startup because the application restoration
    // may itself depend on plugin activation completing.
    void app.restored
      .then(async () => {
        const count = await restoreWorkspace(session, session.userId!, contents);
        console.info(`SRADDHAN CS: restored ${count} missing files from private cloud backup.`);
      })
      .catch((error) => {
        console.warn('SRADDHAN CS cloud restore did not complete:', error);
      })
      .finally(() => {
        restoring = false;
      });

    contents.fileChanged.connect((_sender, change) => {
      if (restoring) return;
      const path = change.newValue?.path || change.oldValue?.path;
      if (!path || path.startsWith('.')) return;
      const prior = pending.get(path);
      if (prior) clearTimeout(prior);
      pending.set(path, setTimeout(async () => {
        pending.delete(path);
        try {
          if (change.type === 'delete') {
            await deleteOne(session, session.userId!, path);
          } else if (change.type === 'rename') {
            if (change.oldValue?.path) await deleteOne(session, session.userId!, change.oldValue.path);
            if (change.newValue?.path) await uploadOne(session, session.userId!, contents, change.newValue.path);
          } else if (change.type === 'new' || change.type === 'save') {
            await uploadOne(session, session.userId!, contents, path);
          }
        } catch (error) {
          console.warn(`SRADDHAN CS cloud backup failed for ${path}:`, error);
        }
      }, 700));
    });

    console.info('SRADDHAN CS private per-student cloud backup is active.');
  }
};

export default plugin;
