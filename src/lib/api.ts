import type { PrivateUser, User, UserProfile } from "./types";

/** Endpoints for the Spacebar instance, discovered from /.well-known/spacebar/client. */
export interface Instance {
  api: string; // e.g. http://localhost:3001/api/v9
  cdn: string; // e.g. http://localhost:3001
  gateway: string; // e.g. ws://localhost:3001
}

const TOKEN_KEY = "sb.token";

function instanceOrigin(): string {
  const env = import.meta.env.VITE_INSTANCE_URL as string | undefined;
  // In `npm run dev` the page is on Vite's port, so default to the server on :3001.
  const fallback = import.meta.env.DEV ? "http://localhost:3001" : window.location.origin;
  return (env || fallback).replace(/\/+$/, "");
}

let instancePromise: Promise<Instance> | null = null;

export function getInstance(): Promise<Instance> {
  instancePromise ??= discover();
  return instancePromise;
}

async function discover(): Promise<Instance> {
  const origin = instanceOrigin();
  const wsOrigin = origin.replace(/^http/, "ws");
  const fallback: Instance = { api: `${origin}/api/v9`, cdn: origin, gateway: wsOrigin };
  try {
    const res = await fetch(`${origin}/.well-known/spacebar/client`);
    if (!res.ok) return fallback;
    const wk = await res.json();
    const version = wk?.api?.apiVersions?.default ?? "9";
    return {
      api: wk?.api?.baseUrl ? `${String(wk.api.baseUrl).replace(/\/+$/, "")}/api/v${version}` : fallback.api,
      cdn: wk?.cdn?.baseUrl ? String(wk.cdn.baseUrl).replace(/\/+$/, "") : fallback.cdn,
      gateway: wk?.gateway?.baseUrl ? String(wk.gateway.baseUrl).replace(/\/+$/, "") : fallback.gateway,
    };
  } catch {
    return fallback;
  }
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown) {
    super(describeError(body) ?? `Request failed (${status})`);
    this.status = status;
    this.body = body;
  }
}

/** Flattens Spacebar's `{ errors: { field: { _errors: [{message}] } } }` shape into one line. */
function describeError(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const b = body as { message?: string; errors?: Record<string, unknown> };
  const msgs: string[] = [];
  const walk = (v: unknown) => {
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (typeof o.message === "string" && !("errors" in o)) msgs.push(o.message);
    for (const [k, child] of Object.entries(o)) if (k !== "message") walk(child);
  };
  if (b.errors) walk(b.errors);
  return msgs[0] ?? b.message ?? null;
}

/** Pulls the message for one field out of Spacebar's `{ errors: { field: { _errors: [...] } } }`. */
export function fieldError(e: unknown, field: string): string | null {
  if (!(e instanceof ApiError)) return null;
  const errs = (e.body as { errors?: Record<string, { _errors?: { message: string }[] }> })?.errors;
  return errs?.[field]?._errors?.[0]?.message ?? null;
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const inst = await getInstance();
  const headers = new Headers(init.headers);
  const token = tokenStore.get();
  if (token) headers.set("Authorization", token);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(init.json);
  }
  const res = await fetch(`${inst.api}${path}`, { ...init, headers, body });
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export interface LoginResponse {
  token: string | null;
  user_id?: string;
  mfa?: boolean;
  ticket?: string;
}

export const auth = {
  login: (login: string, password: string) => api<LoginResponse>("/auth/login", { method: "POST", json: { login, password } }),
  totp: (code: string, ticket: string) => api<LoginResponse>("/auth/mfa/totp", { method: "POST", json: { code, ticket } }),
  register: (body: { username: string; email: string; password: string; date_of_birth: string }) =>
    api<LoginResponse>("/auth/register", { method: "POST", json: { ...body, consent: true } }),
  me: () => api<PrivateUser>("/users/@me"),
  // Ask the server to email a reset link (204, no body).
  forgot: (login: string) => api<null>("/auth/forgot", { method: "POST", json: { login } }),
  // Complete a reset with the token from the link fragment; returns a fresh session token.
  reset: (password: string, token: string) => api<LoginResponse>("/auth/reset", { method: "POST", json: { password, token } }),
};

/** The response to PATCH /users/@me. A password change also returns a fresh token, which Discord calls `token` and Spacebar `newToken`. */
export type UserUpdateResponse = PrivateUser & { token?: string; newToken?: string };

/** Fields of PATCH /users/@me. Changing username, email or password needs the current `password`. */
export interface UserModify {
  username?: string;
  global_name?: string | null;
  avatar?: string | null; // data: URL, or null to remove
  email?: string;
  password?: string;
  new_password?: string;
}

/** Fields of PATCH /users/@me/profile. */
export interface ProfileModify {
  bio?: string;
  pronouns?: string;
  accent_color?: number | null;
  banner?: string | null; // data: URL, or null to remove
}

export const users = {
  update: (body: UserModify) => api<UserUpdateResponse>("/users/@me", { method: "PATCH", json: body }),
  updateProfile: (body: ProfileModify) => api<Partial<User>>("/users/@me/profile", { method: "PATCH", json: body }),
  profile: (id: string, guildId?: string | null) =>
    api<UserProfile>(`/users/${id}/profile?with_mutual_guilds=false${guildId ? `&guild_id=${guildId}` : ""}`),
  // Both take the current password; the account is signed out on success (204).
  disable: (password: string) => api<null>("/users/@me/disable", { method: "POST", json: { password } }),
  delete: (password: string) => api<null>("/users/@me/delete", { method: "POST", json: { password } }),
};

/** CDN helpers. Hashes starting with `a_` are animated. */
export function avatarUrl(cdn: string, user: Pick<User, "id" | "avatar">, size = 80): string | null {
  if (!user.avatar) return null;
  if (user.avatar.startsWith("data:")) return user.avatar; // unsaved preview
  return `${cdn}/avatars/${user.id}/${user.avatar}.${user.avatar.startsWith("a_") ? "gif" : "png"}?size=${size}`;
}

export function bannerUrl(cdn: string, user: Pick<User, "id" | "banner">, size = 600): string | null {
  if (!user.banner) return null;
  if (user.banner.startsWith("data:")) return user.banner;
  return `${cdn}/banners/${user.id}/${user.banner}.${user.banner.startsWith("a_") ? "gif" : "png"}?size=${size}`;
}

export function guildIconUrl(cdn: string, guild: { id: string; icon?: string | null }, size = 96): string | null {
  return guild.icon ? `${cdn}/icons/${guild.id}/${guild.icon}.png?size=${size}` : null;
}
