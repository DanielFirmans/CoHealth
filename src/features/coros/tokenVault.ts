import * as SecureStore from 'expo-secure-store';

const COROS_TOKEN_KEY = 'joyofit.coros.accessToken';

/** Reads the COROS Training Hub session token from the device keychain/keystore. */
export function getCorosAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(COROS_TOKEN_KEY);
}

/** Stores the COROS Training Hub session token on this device only (never synced or backed up). */
export function setCorosAccessToken(token: string): Promise<void> {
  return SecureStore.setItemAsync(COROS_TOKEN_KEY, token, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export function clearCorosAccessToken(): Promise<void> {
  return SecureStore.deleteItemAsync(COROS_TOKEN_KEY);
}
