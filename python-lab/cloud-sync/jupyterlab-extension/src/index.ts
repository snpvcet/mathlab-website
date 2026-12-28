import { JupyterFrontEnd, JupyterFrontEndPlugin } from '@jupyterlab/application';
import { Token } from '@lumino/coreutils';

interface ISraddhanAuthContext {
  readonly userId: string;
  readonly expiresAt: number | null;
  getAccessToken(): string;
}

declare global {
  interface Window {
    __SRADDHAN_AUTH_READY__?: Promise<boolean>;
    __SRADDHAN_AUTH_CONTEXT__?: ISraddhanAuthContext | null;
  }
}

export interface IStudentSession {
  readonly authenticated: boolean;
  readonly userId: string | null;
  readonly expiresAt: number | null;
  getAccessToken(): string;
}

export const IStudentSession = new Token<IStudentSession>(
  '@sraddhancs/python-lab-auth:IStudentSession'
);

const plugin: JupyterFrontEndPlugin<IStudentSession> = {
  id: '@sraddhancs/python-lab-auth:plugin',
  autoStart: true,
  provides: IStudentSession,
  activate: async (_app: JupyterFrontEnd): Promise<IStudentSession> => {
    try {
      if (!window.__SRADDHAN_AUTH_READY__) {
        throw new Error('The SRADDHAN CS sign-in gate did not start. Reopen the Lab from the portal.');
      }
      await window.__SRADDHAN_AUTH_READY__;
      const context = window.__SRADDHAN_AUTH_CONTEXT__;
      if (!context?.userId) {
        throw new Error('No verified student identity is available.');
      }

      // The bootstrap verifies the access token with Supabase before JupyterLite
      // reads its config. The token remains in memory and is never persisted.
      const userId = context.userId;
      const expiresAt = context.expiresAt;
      const getAccessToken = (): string => context.getAccessToken();

      console.info('SRADDHAN CS Python Laboratory: student session verified.');

      return Object.freeze({
        authenticated: true,
        userId,
        expiresAt,
        getAccessToken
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
