/** COROS Training Hub API regions (`1 = en`, `2 = cn`, `3 = eu`). */
export type CorosRegion = 'en' | 'eu' | 'cn';

export const COROS_API_BASE_URL: Record<CorosRegion, string> = {
  en: 'https://teamapi.coros.com',
  eu: 'https://teameuapi.coros.com',
  cn: 'https://teamcnapi.coros.com',
};

export const COROS_DEFAULT_ACTIVITIES_URL = 'https://t.coros.com/admin/views/activities';

export const COROS_ACTIVITIES_URL: Record<CorosRegion, string> = {
  en: 'https://t.coros.com/admin/views/activities',
  eu: 'https://trainingeu.coros.com/admin/views/activities',
  cn: 'https://trainingcn.coros.com/admin/views/activities',
};

export const COROS_FAQ_API_URL = 'https://faq.coros.com';
export const COROS_STS_SALT = '9y78gpoERW4lBNYL';
export const COROS_STS_APP_ID = '1660188068672619112';

export interface CorosStsConfig {
  env: string;
  bucket: string;
  service: 'aws' | 'aliyun';
  sign: string;
}

export const COROS_STS_CONFIG: Record<CorosRegion, CorosStsConfig> = {
  en: { env: 'en.prod', bucket: 'coros-s3', service: 'aws', sign: 'E34EF0E34A498A54A9C3EAEFC12B7CAF' },
  eu: { env: 'eu.prod', bucket: 'eu-coros', service: 'aws', sign: '877571111A1EE5316E4B590103D4B5B3' },
  cn: { env: 'cn.prod', bucket: 'coros-oss', service: 'aliyun', sign: '9AD4AA35AAFEE6BB1E847A76848D58DF' },
};

export interface CorosStorageConfig {
  bucket: string;
  service: 'aws' | 'aliyun';
  region?: string;
  endpoint: string;
}

export const COROS_STORAGE_CONFIG: Record<CorosRegion, CorosStorageConfig> = {
  en: {
    bucket: 'coros-s3',
    service: 'aws',
    region: 'us-west-1',
    endpoint: 'https://s3.us-west-1.amazonaws.com',
  },
  eu: {
    bucket: 'eu-coros',
    service: 'aws',
    region: 'eu-central-1',
    endpoint: 'https://s3.eu-central-1.amazonaws.com',
  },
  cn: {
    bucket: 'coros-oss',
    service: 'aliyun',
    endpoint: 'https://oss-cn-beijing.aliyuncs.com',
  },
};

const REGION_BY_ID: Record<number, CorosRegion> = { 1: 'en', 2: 'cn', 3: 'eu' };

export const REGION_ID_BY_REGION: Record<CorosRegion, number> = { en: 1, cn: 2, eu: 3 };

/** Maps COROS's numeric region id (`1 = en`, `2 = cn`, `3 = eu`) to {@link CorosRegion}. */
export function regionFromId(regionId: number | string): CorosRegion {
  const numericId = typeof regionId === 'string' ? Number(regionId) : regionId;
  const region = REGION_BY_ID[numericId];
  if (!region) throw new RangeError(`Unsupported COROS regionId: ${regionId}`);
  return region;
}

export function isCorosRegion(value: string | null | undefined): value is CorosRegion {
  return value === 'en' || value === 'eu' || value === 'cn';
}

/**
 * Resolves the upload timezone in quarter-hours east of UTC (`28` is UTC+7, `32` is UTC+8).
 * Valid COROS civil timezones span UTC-12 (`-48`) through UTC+14 (`56`).
 */
export function toCorosTimezone(date: Date = new Date()): number {
  const raw = -date.getTimezoneOffset() / 15;
  const quarterHours = raw === 0 ? 0 : Math.round(raw);
  if (!Number.isInteger(quarterHours) || quarterHours < -48 || quarterHours > 56) {
    throw new RangeError(`COROS timezone must be between -48 and 56 quarter-hours, got ${quarterHours}`);
  }
  return quarterHours;
}
