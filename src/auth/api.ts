export type Role = 'admin' | 'manager' | 'crew'
export type User = { id: string; name: string; email: string; role: Role; status: 'invited' | 'active' | 'disabled' }
export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(path, { method, credentials: 'same-origin', cache: 'no-store', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const data = res.status === 204 ? undefined : await res.json().catch(() => undefined)
  if (!res.ok) throw new ApiError(data?.error || 'Unable to connect. Please retry.', res.status)
  if (res.status !== 204 && data === undefined) throw new ApiError('The server returned an invalid response.', 502)
  return data as T
}
