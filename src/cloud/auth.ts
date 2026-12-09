import { expoClient } from '@better-auth/expo/client';
import { createAuthClient } from 'better-auth/react';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

import { JOYOROGO_CONFIGURED, JOYOROGO_URL } from '@/cloud/config';

const scheme = typeof Constants.expoConfig?.scheme === 'string' ? Constants.expoConfig.scheme : 'joyofit';

type AuthClientShape = ReturnType<typeof createAuthClient> & {
  getCookie: () => Promise<string | null>;
};

const EMPTY_SESSION = { data: null, isPending: false, isRefetching: false, error: null, refetch: async () => ({ data: null, error: null }) };

const offlineAuthClient = {
  useSession: () => EMPTY_SESSION,
  getCookie: async () => '',
  getSession: async () => ({ data: null, error: null }),
  listAccounts: async () => ({ data: [] as { providerId?: string; id?: string }[], error: null }),
  signIn: {
    social: async () => ({ data: null, error: { message: 'disabled' } }),
  },
  signOut: async () => ({ data: null, error: null }),
} as unknown as AuthClientShape;

/**
 * Legacy better-auth client stubbed out when `JOYOROGO_URL` is empty so CoHealth never calls `api.joyorogo.com`.
 */
export const authClient: AuthClientShape = JOYOROGO_CONFIGURED
  ? (createAuthClient({
      baseURL: JOYOROGO_URL,
      plugins: [expoClient({ scheme, storagePrefix: 'joyofit', storage: SecureStore })],
    }) as unknown as AuthClientShape)
  : offlineAuthClient;
