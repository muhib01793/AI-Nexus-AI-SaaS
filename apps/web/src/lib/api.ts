const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';
export async function apiStream(path: string, init: RequestInit = {}, allowRefresh = true): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('accept', 'text/event-stream');
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const organizationId = typeof window !== 'undefined' ? localStorage.getItem('nexus_org') : null;
  if (organizationId) headers.set('x-organization-id', organizationId);
  const response = await fetch(`${API}${path}`, { ...init, headers, credentials: 'include', cache: 'no-store' });
  if (response.status === 401 && allowRefresh && !path.startsWith('/auth/')) {
    const refreshed = await fetch(`${API}/auth/refresh`, { method: 'POST', credentials: 'include' });
    if (refreshed.ok) return apiStream(path, init, false);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message ?? body.detail ?? `Request failed (${response.status})`);
  }
  if (!response.body) throw new Error('The assistant did not return a response stream.');
  return response;
}

export async function api<T = any>(path: string, init: RequestInit = {}, allowRefresh = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const organizationId = typeof window !== 'undefined' ? localStorage.getItem('nexus_org') : null;
  if (organizationId) headers.set('x-organization-id', organizationId);
  const response = await fetch(`${API}${path}`, { ...init, headers, credentials: 'include', cache: 'no-store' });
  if (response.status === 401 && allowRefresh && !path.startsWith('/auth/')) {
    const refreshed = await fetch(`${API}/auth/refresh`, { method: 'POST', credentials: 'include' });
    if (refreshed.ok) return api<T>(path, init, false);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message ?? body.detail ?? `Request failed (${response.status})`);
  }
  return response.status === 204 ? undefined as T : response.json();
}
export const setOrganization = (id: string) => localStorage.setItem('nexus_org', id);
