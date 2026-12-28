import { JupyterFrontEnd, JupyterFrontEndPlugin } from '@jupyterlab/application';
import { ICommandPalette } from '@jupyterlab/apputils';
import { Contents } from '@jupyterlab/services';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { IStudentSession } from './index';

const SUPABASE_URL = 'https://qcdupdeduabzwnpukhaj.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_TUj7Rsxjywqlg1MFiBYfpA_RuTH_aq0';
const WORKSPACE_BUCKET = 'python-student-workspaces';

function makeClient(session: IStudentSession): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        headers.set('apikey', SUPABASE_PUBLISHABLE_KEY);
        headers.set('Authorization', `Bearer ${session.getAccessToken()}`);
        return fetch(input, { ...init, headers, credentials: 'omit' });
      }
    }
  });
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
  client: SupabaseClient,
  userId: string,
  contents: Contents.IManager,
  path: string
): Promise<void> {
  const localPath = safePath(path);
  const model = await contents.get(localPath, { content: true });
  if (model.type === 'directory') return;
  const { body, contentType } = encodeFile(model);
  const remotePath = `${userId}/${localPath}`;
  const { error } = await client.storage.from(WORKSPACE_BUCKET).upload(remotePath, body, {
    upsert: true,
    contentType,
    cacheControl: '0'
  });
  if (error) throw error;
}

async function deleteOne(client: SupabaseClient, userId: string, path: string): Promise<void> {
  const remotePath = `${userId}/${safePath(path)}`;
  const { error } = await client.storage.from(WORKSPACE_BUCKET).remove([remotePath]);
  if (error) throw error;
}

async function listRemoteFiles(
  client: SupabaseClient,
  prefix: string,
  collected: string[] = []
): Promise<string[]> {
  const { data, error } = await client.storage.from(WORKSPACE_BUCKET).list(prefix, {
    limit: 1000,
    offset: 0,
    sortBy: { column: 'name', order: 'asc' }
  });
  if (error) throw error;
  for (const item of data ?? []) {
    if (!item.name || item.name === '.' || item.name === '..') continue;
    const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id === null) {
      await listRemoteFiles(client, fullPath, collected);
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
  client: SupabaseClient,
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

  const { data: blob, error } = await client.storage.from(WORKSPACE_BUCKET).download(remotePath);
  if (error) throw error;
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
  client: SupabaseClient,
  userId: string,
  contents: Contents.IManager
): Promise<number> {
  const remotePaths = await listRemoteFiles(client, userId);
  let restored = 0;
  for (const path of remotePaths) {
    if (await restoreOne(client, contents, path)) restored++;
  }
  return restored;
}

async function backupWorkspace(
  client: SupabaseClient,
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
        await uploadOne(client, userId, contents, child);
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

    const client = makeClient(session);
    const contents = app.serviceManager.contents;
    let restoring = true;
    const pending = new Map<string, ReturnType<typeof setTimeout>>();

    const backupCommand = 'sraddhancs:backup-private-workspace';
    const restoreCommand = 'sraddhancs:restore-private-workspace';

    app.commands.addCommand(backupCommand, {
      label: 'SRADDHAN CS: Back up my Python Lab to private cloud storage',
      execute: async () => {
        const count = await backupWorkspace(client, session.userId!, contents);
        console.info(`SRADDHAN CS: backed up ${count} workspace files.`);
        return count;
      }
    });

    app.commands.addCommand(restoreCommand, {
      label: 'SRADDHAN CS: Restore missing files from my private cloud backup',
      execute: async () => {
        restoring = true;
        try {
          const count = await restoreWorkspace(client, session.userId!, contents);
          console.info(`SRADDHAN CS: restored ${count} missing workspace files.`);
          return count;
        } finally {
          restoring = false;
        }
      }
    });

    palette.addItem({ command: backupCommand, category: 'SRADDHAN CS' });
    palette.addItem({ command: restoreCommand, category: 'SRADDHAN CS' });

    try {
      await app.restored;
      const count = await restoreWorkspace(client, session.userId, contents);
      console.info(`SRADDHAN CS: restored ${count} missing files from private cloud backup.`);
    } catch (error) {
      console.warn('SRADDHAN CS cloud restore did not complete:', error);
    } finally {
      restoring = false;
    }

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
            await deleteOne(client, session.userId!, path);
          } else if (change.type === 'rename') {
            if (change.oldValue?.path) await deleteOne(client, session.userId!, change.oldValue.path);
            if (change.newValue?.path) await uploadOne(client, session.userId!, contents, change.newValue.path);
          } else if (change.type === 'new' || change.type === 'save') {
            await uploadOne(client, session.userId!, contents, path);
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
