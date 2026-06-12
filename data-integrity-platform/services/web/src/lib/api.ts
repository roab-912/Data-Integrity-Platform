import { env, requireEnv } from "./env";

/**
 * Server-side client for the core integrity API.
 *
 * Two call styles:
 *  - `apiFetch(path, { apiKey })` — act on behalf of a client (their dip_ key)
 *  - `apiAdminFetch(path)`        — privileged calls using the admin key
 *
 * The admin key and client keys live only on the server and are never exposed
 * to the browser.
 */

export interface ApiError {
  status: number;
  message: string;
}

interface ApiFetchOptions extends Omit<RequestInit, "headers"> {
  apiKey?: string;
  headers?: Record<string, string>;
}

async function doFetch<T>(path: string, opts: ApiFetchOptions): Promise<T> {
  const { apiKey, headers = {}, ...rest } = opts;
  const res = await fetch(`${env.apiBaseUrl}${path}`, {
    ...rest,
    // Server-to-server calls must not be cached.
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { "x-api-key": apiKey } : {}),
      ...headers,
    },
  });

  const text = await res.text();
  const body = text ? JSON.parse(text) : {};

  if (!res.ok) {
    const err: ApiError = {
      status: res.status,
      message: (body as { error?: string }).error || `API error ${res.status}`,
    };
    throw err;
  }

  return (body as { data: T }).data;
}

export function apiFetch<T>(path: string, apiKey: string, opts: ApiFetchOptions = {}): Promise<T> {
  return doFetch<T>(path, { ...opts, apiKey });
}

export function apiAdminFetch<T>(path: string, opts: ApiFetchOptions = {}): Promise<T> {
  // Validated at call time so `next build` doesn't require the secret.
  return doFetch<T>(path, { ...opts, apiKey: requireEnv("ADMIN_API_KEY") });
}
