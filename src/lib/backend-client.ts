const BACKEND_HTTP_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';

let cachedToken: string | null = null;
let tokenPromise: Promise<string | null> | null = null;

export async function fetchToken(): Promise<string | null> {
  if (cachedToken) return cachedToken;
  if (tokenPromise) return tokenPromise;
  tokenPromise = (async () => {
    try {
      const res = await fetch('/api/auth/api-token');
      const json = await res.json();
      if (json.success && json.token) {
        cachedToken = json.token;
        return json.token;
      }
      return null;
    } catch {
      return null;
    } finally {
      tokenPromise = null;
    }
  })();
  return tokenPromise;
}

async function refreshToken(): Promise<string | null> {
  cachedToken = null;
  try {
    await fetch('/api/auth/refresh', { method: 'POST' });
  } catch {
    // ignore
  }
  return fetchToken();
}

async function request<T = any>(path: string, options: RequestInit, retried = false): Promise<T> {
  let token = await fetchToken();
  if (!token) {
    token = await refreshToken();
    if (!token) return { success: false, error: 'Unauthorized' } as T;
  }

  const res = await fetch(`${BACKEND_HTTP_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  if (res.status === 401 && !retried) {
    token = await refreshToken();
    if (token) return request(path, options, true);
    return { success: false, error: 'Unauthorized' } as T;
  }

  return res.json();
}

export async function apiGet<T = any>(path: string): Promise<T> {
  return request<T>(path, { method: 'GET' });
}

export async function apiPost<T = any>(path: string, body?: any): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function clearTokenCache() {
  cachedToken = null;
}
