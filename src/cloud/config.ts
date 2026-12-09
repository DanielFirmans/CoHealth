import Constants from 'expo-constants';

interface CloudExtra {
  joyorogoUrl?: string;
  cloudUrl?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as CloudExtra;

const trimSlash = (url: string) => url.trim().replace(/\/+$/, '');

/** External JoyoRogo server integration is disabled by default in CoHealth. */
export const JOYOROGO_URL = trimSlash(process.env.EXPO_PUBLIC_JOYOROGO_URL || extra.joyorogoUrl || '');

export const JOYOROGO_CONFIGURED = JOYOROGO_URL !== '';

/** External cloud server origin; empty when running standalone/Huawei-direct. */
export const CLOUD_URL = trimSlash(process.env.EXPO_PUBLIC_JOYOFIT_CLOUD_URL || extra.cloudUrl || '');

export const CLOUD_CONFIGURED = CLOUD_URL !== '';
