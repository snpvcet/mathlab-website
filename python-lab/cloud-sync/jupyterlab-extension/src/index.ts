import { JupyterFrontEnd, JupyterFrontEndPlugin } from '@jupyterlab/application';
import { Token } from '@lumino/coreutils';

const PORTAL_ORIGIN = 'https://mathlab-website.pages.dev';
const SUPABASE_URL = 'https://qcdupdeduabzwnpukhaj.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_TUj7Rsxjywqlg1MFiBYfpA_RuTH_aq0';

export interface IStudentSession {
  readonly authenticated: boolean;
  readonly userId: string | null;
  readonly expiresAt: number | null;
  getAccessToken(): string;
}

export const IStudentSession = new Token<IStudentSession>(
  '@sraddhancs/python-lab-auth:IStudentSession'
);

interface PortalAuthMessage {
  type: 'SRADDHAN_PYLAB_AUTH';
  requestId: string;
  accessToken: string;
  expiresAt: number | null;
}

function requestPortalToken(): Promise<PortalAuthMessage> {
  if (!window.opener || window.opener.closed) {
    return Promise.reject(
      new Error('Open the Python Laboratory from your signed-in SRADDHAN CS portal.')
    );
  }

  return new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID();
    const timeoutId = window.setTimeout(() => {
      window.removeEventListener('message', onMessage);
      reject(new Error('Portal sign-in timed out. Close this tab and reopen the Lab from the portal.'));
    }, 15000);

    function finish(error?: Error, message?: PortalAuthMessage): void {
      window.clearTimeout(timeoutId);
      window.removeEventListener('message', onMessage);
      if (error) {
        reject(error);
      } else if (message) {
        resolve(message);
      }
    }

    function onMessage(event: MessageEvent): void {
      if (event.origin !== PORTAL_ORIGIN) return;
      if (event.source !== window.opener) return;
      if (event.data?.requestId !== requestId) return;

      if (event.data.type === 'SRADDHAN_PYLAB_AUTH_ERROR') {
        finish(new Error('The portal did not provide an authenticated student session.'));
        return;
      }

      if (event.data.type !== 'SRADDHAN_PYLAB_AUTH') return;
      if (typeof event.data.accessToken !== 'string' || event.data.accessToken.length < 20) return;

      const expiresAt =
        typeof event.data.expiresAt === 'number' ? event.data.expiresAt : null;

      if (expiresAt !== null && expiresAt * 1000 <= Date.now()) {
        finish(new Error('The portal session has expired. Sign in again and reopen the Lab.'));
        return;
      }

      finish(undefined, {
        type: 'SRADDHAN_PYLAB_AUTH',
        requestId,
        accessToken: event.data.accessToken,
        expiresAt
      });
    }

    window.addEventListener('message', onMessage);
    window.opener.postMessage(
      { type: 'SRADDHAN_PYLAB_AUTH_REQUEST', requestId },
      PORTAL_ORIGIN
    );
  });
}

async function verifyStudentToken(accessToken: string): Promise<string> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`
    },
    cache: 'no-store',
    credentials: 'omit'
  });

  if (!response.ok) {
    throw new Error('Supabase could not verify the portal session. Please sign in again.');
  }

  const user = (await response.json()) as { id?: unknown };
  if (typeof user.id !== 'string' || !user.id) {
    throw new Error('Supabase returned no verified student identity.');
  }

  return user.id;
}

const plugin: JupyterFrontEndPlugin<IStudentSession> = {
  id: '@sraddhancs/python-lab-auth:plugin',
  autoStart: true,
  provides: IStudentSession,
  activate: async (_app: JupyterFrontEnd): Promise<IStudentSession> => {
    try {
      const handoff = await requestPortalToken();
      const userId = await verifyStudentToken(handoff.accessToken);

      // Keep the access token only in this in-memory closure.
      // Do not write it to browser storage, notebook files, URLs, or logs.
      const token = handoff.accessToken;
      const expiry = handoff.expiresAt;

      console.info('SRADDHAN CS Python Laboratory: student session verified.');

      return Object.freeze({
        authenticated: true,
        userId,
        expiresAt: expiry,
        getAccessToken: (): string => {
          if (expiry !== null && expiry * 1000 <= Date.now()) {
            throw new Error('Student session expired. Reopen the Python Laboratory from the portal.');
          }
          return token;
        }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Student authentication failed.';
      console.error('SRADDHAN CS Python Laboratory authentication:', message);

      return Object.freeze({
        authenticated: false,
        userId: null,
        expiresAt: null,
        getAccessToken: (): string => {
          throw new Error('No verified student session is available. ' + message);
        }
      });
    }
  }
};

export default plugin;
