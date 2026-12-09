export const API_BASE_URL = process.env.APP_URL ?? "http://localhost:3100";

let ipCounter = 0;

function randomIp(): string {
  ipCounter += 1;
  const a = 10 + (ipCounter % 200);
  const b = (Date.now() % 250) + 1;
  const c = Math.floor(Math.random() * 250) + 1;
  return `${a}.${b}.${c}.${(ipCounter % 250) + 1}`;
}

function readSetCookies(response: Response): string[] {
  const headers = response.headers as Headers & {
    getSetCookie?: () => string[];
  };
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }
  const joined = response.headers.get("set-cookie");
  return joined ? [joined] : [];
}

export type RequestOptions = {
  csrf?: boolean;
  origin?: string;
  headers?: Record<string, string>;
  cookies?: string;
};

export class ApiClient {
  readonly ip: string;
  readonly cookies = new Map<string, string>();
  sessionStorage: string | null = null;

  constructor(ip: string = randomIp()) {
    this.ip = ip;
  }

  get sessionCookie(): string | null {
    return this.cookies.get("qz_session") ?? null;
  }

  get csrfToken(): string {
    return this.cookies.get("qz_csrf") ?? "";
  }

  cookieHeader(): string {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }

  clearCookies(): void {
    this.cookies.clear();
  }

  private absorbCookies(response: Response): void {
    for (const raw of readSetCookies(response)) {
      const [pair] = raw.split(";");
      if (!pair) continue;
      const separator = pair.indexOf("=");
      if (separator <= 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired = /max-age=0/i.test(raw);
      if (expired || value === "") {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, decodeURIComponent(value));
      }
    }
  }

  async request(
    path: string,
    init: RequestInit = {},
    options: RequestOptions = {},
  ): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("x-forwarded-for", this.ip);

    const cookie = options.cookies ?? this.cookieHeader();
    if (cookie) headers.set("cookie", cookie);
    if (options.origin) headers.set("origin", options.origin);
    if (init.body && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      redirect: "manual",
    });

    this.absorbCookies(response);
    return response;
  }

  async get(path: string, options: RequestOptions = {}): Promise<Response> {
    return this.request(path, { method: "GET" }, options);
  }

  async post(
    path: string,
    body: unknown,
    options: RequestOptions = {},
  ): Promise<Response> {
    const headers: Record<string, string> = { ...(options.headers ?? {}) };
    if (options.csrf !== false && !headers["x-quiz-csrf"]) {
      headers["x-quiz-csrf"] = this.csrfToken;
    }

    return this.request(
      path,
      { method: "POST", body: JSON.stringify(body), headers },
      options,
    );
  }

  async start(): Promise<Response> {
    return this.post(
      "/api/quiz/start",
      { acceptRules: true },
      { csrf: false },
    );
  }

  async json<T = Record<string, unknown>>(response: Response): Promise<T> {
    return (await response.json()) as T;
  }

  async sessionId(): Promise<string> {
    const cookie = this.sessionCookie;
    if (!cookie) throw new Error("Client has no session cookie.");
    return cookie.slice(0, cookie.indexOf("."));
  }

  async sessionPayload(): Promise<Record<string, unknown>> {
    const id = await this.sessionId();
    const response = await this.get(`/api/quiz/session/${id}`);
    return this.json(response);
  }
}

export type ErrorBody = {
  error: {
    code: string;
    message: string;
    details?: unknown;
    retryAfter?: number;
    resultUrl?: string;
    quizUrl?: string;
  };
};

export function tamperCookie(cookie: string): string {
  const separator = cookie.indexOf(".");
  if (separator <= 0) return `${cookie}x`;
  const id = cookie.slice(0, separator);
  const token = cookie.slice(separator + 1);
  const last = token.slice(-1);
  const replacement = last === "A" ? "B" : "A";
  return `${id}.${token.slice(0, -1)}${replacement}`;
}

export function collectKeys(value: unknown, keys: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, keys);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      keys.add(key);
      collectKeys(child, keys);
    }
  }
  return keys;
}
