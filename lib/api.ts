/*
 * The Subvera backend (the Flask API in python_projects/subvera). Screens don't call this directly:
 * they go through useApp() in components/app/AppContext.tsx, which uses these helpers.
 *
 * The browser calls the API itself rather than going through a Next.js route, because uploads can be
 * 100 MB and serverless functions cap request bodies far below that. The API allows this origin via CORS.
 */

/**
 * Set NEXT_PUBLIC_API_URL to the backend's address. Next.js inlines it at build time, so changing it
 * means rebuilding. The fallback is the backend's default dev address.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/+$/, "");

const TOKEN_KEY = "subvera.token";

/** An error response from the API. `message` is a plain sentence that can be shown as is. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details: string[] = [],
  ) {
    super(message);
  }
}

/*
 * The sign-in token. "Keep me signed in" puts it in localStorage, otherwise sessionStorage, which the
 * browser clears when the tab closes. Storage can throw (private windows, blocked site data), so every
 * access is guarded and the app then simply asks the user to sign in.
 */
export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string, remember: boolean) {
  try {
    clearToken();
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch {
    // The session lasts until reload instead.
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {}
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "Subvera can’t reach the server. Check your connection and try again.");
  }
  if (!res.ok) {
    // A rejected token is no use any more; the app sends the user back to sign in.
    if (res.status === 401) clearToken();
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.error ?? `Something went wrong (${res.status}). Try again.`, body.details ?? []);
  }
  return res;
}

/** JSON request. Pass `json` for a JSON body or `form` for multipart (file uploads). */
export async function api<T>(path: string, opts: { method?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  const { method = "GET", json, form } = opts;
  const res = await request(path, {
    method,
    headers: json === undefined ? undefined : { "Content-Type": "application/json" },
    body: form ?? (json === undefined ? undefined : JSON.stringify(json)),
  });
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/**
 * Download a file the API generates (PDF report, comment sheet). It needs the sign-in header, so it
 * can't be a plain link: fetch it, then save it under the name the server gives.
 */
export async function download(path: string, fallbackName: string) {
  const res = await request(path);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName(res.headers.get("Content-Disposition")) ?? fallbackName;
  a.click();
  URL.revokeObjectURL(url);
}

/** The file name from a Content-Disposition header, preferring the UTF-8 form. */
function fileName(header: string | null) {
  if (!header) return null;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8) return decodeURIComponent(utf8[1]);
  return /filename="?([^";]+)"?/i.exec(header)?.[1] ?? null;
}
