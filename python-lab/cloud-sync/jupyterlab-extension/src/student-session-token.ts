import { Token } from '@lumino/coreutils';

export interface IStudentSession {
  readonly authenticated: boolean;
  readonly userId: string | null;
  readonly expiresAt: number | null;
  getAccessToken(): string;
}

export const IStudentSession = new Token<IStudentSession>(
  '@sraddhancs/python-lab-auth:IStudentSession'
);
