import {
  COROS_API_BASE_URL,
  COROS_STORAGE_CONFIG,
  COROS_STS_SALT,
  COROS_WEB_BASE_URL,
  REGION_ID_BY_REGION,
  regionFromId,
  type CorosRegion,
} from './constants';
import { base64ToUtf8, md5Hex } from './md5';
import { buildAliyunOssPutHeaders, buildAwsS3PutHeaders, type BucketCredentials } from './signing';
import { createCorosZip } from './zip';

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const REQUEST_TIMEOUT_MS = 30_000;
const IMPORT_TIMEOUT_MS = 60_000;
const SUCCESS_RESULT = '0000';

export class CorosAuthError extends Error {
  readonly reason?: string;

  constructor(message = 'COROS session is invalid or expired.', reason?: string) { // i18n-ok: protocol fallback error
    super(message);
    this.name = 'CorosAuthError';
    this.reason = reason;
  }
}

export class CorosApiError extends Error {
  readonly result: string;
  readonly apiCode?: string;

  constructor(message: string, options: { result: string; apiCode?: string }) {
    super(message);
    this.name = 'CorosApiError';
    this.result = options.result;
    this.apiCode = options.apiCode;
  }
}

export class CorosHttpError extends Error {
  readonly status: number;
  readonly url: string;

  constructor(message: string, options: { status: number; url: string; cause?: unknown }) {
    super(message, { cause: options.cause });
    this.name = 'CorosHttpError';
    this.status = options.status;
    this.url = options.url;
  }
}

export class CorosStsError extends Error {
  readonly code: number;

  constructor(message: string, code: number) {
    super(message);
    this.name = 'CorosStsError';
    this.code = code;
  }
}

/** Strips any occurrence of `token` before surfacing or storing an error string. */
export function redactToken(message: string, token: string | undefined): string {
  return token ? message.split(token).join('[redacted]') : message;
}

interface ApiEnvelope<T> {
  result?: string;
  message?: string;
  apiCode?: string;
  data?: T;
}

interface LoginPayload {
  accessToken?: string;
  userId?: string | number;
  nickname?: string;
  email?: string;
  regionId?: number | string;
}

interface AccountPayload {
  userId?: string | number;
  nickname?: string;
  email?: string;
  regionId?: number | string;
}

interface StsEnvelope {
  code?: number;
  msg?: string;
  reason?: string;
  data?: { credentials?: string; service?: string };
}

interface RawBucketCredentials {
  AccessKeyId?: string;
  SecretAccessKey?: string;
  SessionToken?: string;
  AccessKeySecret?: string;
  SecurityToken?: string;
  Region?: string;
  Bucket?: string;
}

export interface CorosSession {
  accessToken: string;
  userId: string;
  region: CorosRegion;
  email: string | null;
  nickname: string | null;
}

export interface CorosImportResponse {
  id?: string | number;
  idString?: string;
  status: number;
  errorSize?: number;
  finishSize?: number;
}

export interface CorosUploadResult {
  importId: string;
  status: number;
  done: boolean;
  md5: string;
}

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

function buildUrl(baseUrl: string, path: string, params?: Record<string, string>): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = path.replace(/^\/+/, '');
  const url = new URL(`${cleanBase}/${cleanPath}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
  }
  return url.toString();
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number, fetchFn: FetchLike): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } catch (cause) {
    if (controller.signal.aborted) {
      throw new CorosHttpError(`Request timed out after ${timeoutMs}ms`, { status: 0, url, cause });
    }
    throw new CorosHttpError(`Network request failed: ${cause instanceof Error ? cause.message : String(cause)}`, {
      status: 0,
      url,
      cause,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function corosApiRequest<T>(
  url: string,
  init: RequestInit,
  accessToken: string | undefined,
  timeoutMs: number,
  fetchFn: FetchLike,
): Promise<T> {
  const res = await fetchWithTimeout(url, init, timeoutMs, fetchFn);
  const text = await res.text();
  let body: ApiEnvelope<T>;
  try {
    body = JSON.parse(text) as ApiEnvelope<T>;
  } catch (cause) {
    throw new CorosHttpError(`COROS returned non-JSON response (HTTP ${res.status})`, { status: res.status, url, cause });
  }

  if (typeof body?.result !== 'string') {
    if (res.status === 401 || res.status === 403) throw new CorosAuthError();
    throw new CorosHttpError(`Unexpected COROS response (HTTP ${res.status})`, { status: res.status, url });
  }

  if (body.result !== SUCCESS_RESULT) {
    const safeMsg = redactToken(body.message || 'COROS request failed', accessToken);
    if (res.status === 401 || body.result === '1019' || body.apiCode === '1019') {
      throw new CorosAuthError(safeMsg);
    }
    throw new CorosApiError(safeMsg, { result: body.result, apiCode: body.apiCode });
  }

  if (!res.ok) {
    throw new CorosHttpError(`COROS returned HTTP ${res.status}`, { status: res.status, url });
  }
  if (!('data' in body) || body.data === undefined) {
    throw new CorosApiError('COROS response missing data', { result: body.result, apiCode: body.apiCode });
  }
  return body.data;
}

/**
 * Signs in to COROS Training Hub with email and password (`account/login`), sending an MD5-hashed password.
 * Uses the discovery host so accounts from any region (`en`, `eu`, `cn`, `sg`) resolve their authoritative `regionId`.
 */
export async function corosLogin(
  credentials: { email: string; password: string },
  fetchFn: FetchLike = globalThis.fetch,
): Promise<CorosSession> {
  const url = buildUrl(COROS_API_BASE_URL.cn, 'account/login');
  const data = await corosApiRequest<LoginPayload>(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        account: credentials.email.trim(),
        accountType: 2,
        pwd: md5Hex(credentials.password),
      }),
    },
    undefined,
    REQUEST_TIMEOUT_MS,
    fetchFn,
  );
  if (!data.accessToken || !data.userId) {
    throw new CorosAuthError('COROS login response did not include a session token.');
  }
  const region = data.regionId !== undefined ? regionFromId(data.regionId) : 'en';
  return {
    accessToken: data.accessToken,
    userId: String(data.userId),
    region,
    email: data.email ?? credentials.email.trim(),
    nickname: data.nickname ?? null,
  };
}

/** Validates an existing Training Hub browser token (`CPL-coros-token`) via `account/query`. */
export async function corosVerifyToken(
  accessToken: string,
  region: CorosRegion,
  fetchFn: FetchLike = globalThis.fetch,
): Promise<CorosSession> {
  const trimmed = accessToken.trim();
  if (!trimmed) throw new CorosAuthError('COROS session token is required.');
  const url = buildUrl(COROS_API_BASE_URL[region], 'account/query');
  const data = await corosApiRequest<AccountPayload>(
    url,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        accessToken: trimmed,
      },
    },
    trimmed,
    REQUEST_TIMEOUT_MS,
    fetchFn,
  );
  if (!data.userId) throw new CorosAuthError();
  const resolvedRegion = data.regionId !== undefined ? regionFromId(data.regionId) : region;
  return {
    accessToken: trimmed,
    userId: String(data.userId),
    region: resolvedRegion,
    email: data.email ?? null,
    nickname: data.nickname ?? null,
  };
}

/** Fetches temporary S3/OSS upload credentials from `<trainingHost>/api/proxy/oss/sts` using the session cookie. */
export async function fetchCorosSts(
  region: CorosRegion,
  accessToken: string,
  fetchFn: FetchLike = globalThis.fetch,
): Promise<BucketCredentials> {
  const trimmed = accessToken.trim();
  if (!trimmed) throw new CorosAuthError('COROS session token is required.');

  const storage = COROS_STORAGE_CONFIG[region];
  const url = buildUrl(COROS_WEB_BASE_URL[region], 'api/proxy/oss/sts');
  const res = await fetchWithTimeout(
    url,
    {
      method: 'GET',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
        Cookie: `CPL-coros-token=${trimmed}; CPL-coros-region=${REGION_ID_BY_REGION[region]}`,
      },
    },
    REQUEST_TIMEOUT_MS,
    fetchFn,
  );
  const text = await res.text();
  let body: StsEnvelope;
  try {
    body = JSON.parse(text) as StsEnvelope;
  } catch (cause) {
    if (res.status === 401 || res.status === 403) throw new CorosAuthError();
    throw new CorosHttpError(`COROS STS returned non-JSON response (HTTP ${res.status})`, { status: res.status, url, cause });
  }

  const code = body.code ?? res.status;
  if (res.status === 401 || res.status === 403 || code === 401 || code === 403) {
    const reason = body.reason?.trim() ? redactToken(body.reason.trim(), trimmed) : undefined;
    const baseMsg = redactToken(body.msg || 'COROS session is invalid or expired.', trimmed);
    const detail = reason && !baseMsg.includes(reason) ? `${baseMsg} (${reason})` : baseMsg;
    throw new CorosAuthError(detail, reason);
  }
  if (code !== 200 || !body.data?.credentials) {
    throw new CorosStsError(redactToken(body.msg ?? `STS request failed (${code})`, trimmed), code);
  }

  const encoded = body.data.credentials.replace(COROS_STS_SALT, '');
  let raw: RawBucketCredentials;
  try {
    raw = JSON.parse(base64ToUtf8(encoded)) as RawBucketCredentials;
  } catch (cause) {
    throw new CorosHttpError('COROS STS credentials could not be decoded', { status: res.status, url, cause });
  }

  const accessKeyId = raw.AccessKeyId;
  const secretAccessKey = raw.SecretAccessKey ?? raw.AccessKeySecret;
  const securityToken = raw.SessionToken ?? raw.SecurityToken;
  if (!accessKeyId || !secretAccessKey || !securityToken) {
    throw new CorosStsError(`COROS STS credentials for ${region} are incomplete`, code);
  }

  const rawService = body.data.service?.trim().toLowerCase();
  const service: 'aws' | 'aliyun' = rawService === 'aws' || rawService === 'aliyun' ? rawService : storage.service;
  const bucket = raw.Bucket?.trim() || storage.bucket;
  const resolvedRegion = raw.Region?.trim() || storage.region;

  return {
    accessKeyId,
    secretAccessKey,
    securityToken,
    region: resolvedRegion,
    bucket,
    service,
  };
}

/** Uploads the zipped FIT archive directly to COROS's regional AWS S3 or Aliyun OSS bucket. */
export async function uploadZipToCorosStorage(
  creds: BucketCredentials,
  region: CorosRegion,
  key: string,
  zipBytes: Uint8Array,
  fetchFn: FetchLike = globalThis.fetch,
): Promise<void> {
  const storage = COROS_STORAGE_CONFIG[region];
  const service = creds.service ?? storage.service;
  const bucket = creds.bucket || storage.bucket;
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  let url: string;
  let headers: Record<string, string>;

  if (service === 'aliyun') {
    const endpoint = creds.region
      ? new URL(`https://${creds.region.startsWith('oss-') ? creds.region : `oss-${creds.region}`}.aliyuncs.com`)
      : new URL(storage.endpoint);
    url = `${endpoint.protocol}//${bucket}.${endpoint.host}/${encodedKey}`;
    headers = buildAliyunOssPutHeaders(creds, bucket, key, zipBytes);
  } else {
    const awsRegion = creds.region ?? storage.region;
    if (!awsRegion) throw new TypeError('AWS S3 upload requires a signing region');
    const host = `${bucket}.s3.${awsRegion}.amazonaws.com`;
    url = `https://${host}/${encodedKey}`;
    headers = buildAwsS3PutHeaders(creds, awsRegion, host, key, zipBytes);
  }

  const res = await fetchWithTimeout(
    url,
    {
      method: 'PUT',
      headers,
      body: toArrayBuffer(zipBytes),
    },
    IMPORT_TIMEOUT_MS,
    fetchFn,
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new CorosHttpError(`COROS storage upload failed (HTTP ${res.status})${detail ? `: ${detail.slice(0, 200)}` : ''}`, {
      status: res.status,
      url,
    });
  }
}

export async function postCorosActivityImport(
  options: {
    accessToken: string;
    region: CorosRegion;
    body: {
      source: number;
      timezone: number;
      bucket: string;
      md5: string;
      size: number;
      object: string;
      serviceName: string;
      oriFileName: string;
    };
  },
  fetchFn: FetchLike = globalThis.fetch,
): Promise<CorosImportResponse> {
  const url = buildUrl(COROS_API_BASE_URL[options.region], 'activity/fit/import');
  const formData = new FormData();
  formData.append('jsonParameter', JSON.stringify(options.body));
  return corosApiRequest<CorosImportResponse>(
    url,
    {
      method: 'POST',
      headers: { AccessToken: options.accessToken },
      body: formData,
    },
    options.accessToken,
    IMPORT_TIMEOUT_MS,
    fetchFn,
  );
}

/** Lists recent COROS import jobs so in-progress uploads can be polled without re-uploading. */
export async function getCorosImportList(
  options: { accessToken: string; region: CorosRegion; size?: number },
  fetchFn: FetchLike = globalThis.fetch,
): Promise<CorosImportResponse[]> {
  const url = buildUrl(COROS_API_BASE_URL[options.region], 'activity/fit/getImportSportList');
  const data = await corosApiRequest<CorosImportResponse[]>(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        accessToken: options.accessToken,
      },
      body: JSON.stringify({ size: options.size ?? 10 }),
    },
    options.accessToken,
    REQUEST_TIMEOUT_MS,
    fetchFn,
  );
  return Array.isArray(data) ? data : [];
}

/** Packages a FIT file as `{md5}.zip`, uploads it via STS to COROS storage, and triggers `activity/fit/import`. */
export async function uploadFitToCoros(
  params: {
    accessToken: string;
    userId: string;
    region: CorosRegion;
    fitBytes: Uint8Array;
    filename: string;
    timezone: number;
  },
  fetchFn: FetchLike = globalThis.fetch,
): Promise<CorosUploadResult> {
  const md5 = md5Hex(params.fitBytes);
  const zipBytes = createCorosZip(params.fitBytes, `${md5}/${params.filename}`);
  const creds = await fetchCorosSts(params.region, params.accessToken, fetchFn);
  const storage = COROS_STORAGE_CONFIG[params.region];
  const bucket = creds.bucket || storage.bucket;
  const serviceName = creds.service ?? storage.service;
  const remoteKey = `fit_zip/${params.userId}/${md5}.zip`;

  await uploadZipToCorosStorage(creds, params.region, remoteKey, zipBytes, fetchFn);
  const imported = await postCorosActivityImport(
    {
      accessToken: params.accessToken,
      region: params.region,
      body: {
        source: 1,
        timezone: params.timezone,
        bucket,
        md5,
        size: params.fitBytes.byteLength,
        object: remoteKey,
        serviceName,
        oriFileName: params.filename,
      },
    },
    fetchFn,
  );

  return {
    importId: String(imported.idString ?? imported.id ?? ''),
    status: imported.status,
    done: imported.status === 2,
    md5,
  };
}
