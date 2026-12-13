/**
 * Minimal Spacebar gateway client: JSON encoding, no compression.
 * Handles HELLO → IDENTIFY, heartbeats, RESUME and reconnect with backoff.
 */

export const Op = {
  Dispatch: 0,
  Heartbeat: 1,
  Identify: 2,
  PresenceUpdate: 3,
  Resume: 6,
  RequestGuildMembers: 8,
  Reconnect: 7,
  InvalidSession: 9,
  Hello: 10,
  HeartbeatAck: 11,
  LazyRequest: 14,
} as const;

interface Payload {
  op: number;
  d?: unknown;
  s?: number | null;
  t?: string | null;
}

export type DispatchHandler = (event: string, data: any) => void;
export type StatusHandler = (status: "connecting" | "ready" | "reconnecting" | "closed") => void;

export class Gateway {
  private ws: WebSocket | null = null;
  private seq: number | null = null;
  private sessionId: string | null = null;
  private resumeUrl: string | null = null;
  private heartbeatTimer: number | null = null;
  private acked = true;
  private attempts = 0;
  private stopped = false;
  private url: string;
  private token: string;
  private onDispatch: DispatchHandler;
  private onStatus: StatusHandler;

  constructor(url: string, token: string, onDispatch: DispatchHandler, onStatus: StatusHandler) {
    this.url = url;
    this.token = token;
    this.onDispatch = onDispatch;
    this.onStatus = onStatus;
  }

  /** Use a new token for future identifies/resumes (after a password change). */
  setToken(token: string) {
    this.token = token;
  }

  connect() {
    this.stopped = false;
    const base = this.resumeUrl ?? this.url;
    const ws = new WebSocket(`${base.replace(/\/+$/, "")}/?v=9&encoding=json`);
    this.ws = ws;
    this.onStatus(this.attempts ? "reconnecting" : "connecting");
    ws.onmessage = (ev) => this.handle(JSON.parse(ev.data as string) as Payload);
    ws.onclose = (ev) => {
      this.stopHeartbeat();
      if (this.stopped) return this.onStatus("closed");
      // 4004 = authentication failed; don't loop.
      if (ev.code === 4004) {
        this.onStatus("closed");
        this.onDispatch("__AUTH_FAILED", null);
        return;
      }
      const delay = Math.min(30_000, 1000 * 2 ** this.attempts++) * (0.5 + Math.random() / 2);
      this.onStatus("reconnecting");
      window.setTimeout(() => this.connect(), delay);
    };
  }

  close() {
    this.stopped = true;
    this.stopHeartbeat();
    this.ws?.close(1000);
  }

  send(op: number, d: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ op, d }));
  }

  private handle(p: Payload) {
    if (p.s != null) this.seq = p.s;
    switch (p.op) {
      case Op.Hello: {
        const interval = (p.d as { heartbeat_interval: number }).heartbeat_interval;
        this.startHeartbeat(interval);
        if (this.sessionId) this.send(Op.Resume, { token: this.token, session_id: this.sessionId, seq: this.seq });
        else this.identify();
        break;
      }
      case Op.HeartbeatAck:
        this.acked = true;
        break;
      case Op.Heartbeat:
        this.send(Op.Heartbeat, this.seq);
        break;
      case Op.Reconnect:
        this.ws?.close(4000);
        break;
      case Op.InvalidSession:
        this.sessionId = null;
        this.resumeUrl = null;
        this.seq = null;
        window.setTimeout(() => this.identify(), 1000 + Math.random() * 4000);
        break;
      case Op.Dispatch: {
        if (p.t === "READY") {
          const d = p.d as { session_id: string; resume_gateway_url?: string };
          this.sessionId = d.session_id;
          this.resumeUrl = d.resume_gateway_url ?? null;
          this.attempts = 0;
          this.onStatus("ready");
        } else if (p.t === "RESUMED") {
          this.attempts = 0;
          this.onStatus("ready");
        }
        this.onDispatch(p.t!, p.d);
        break;
      }
    }
  }

  private identify() {
    this.send(Op.Identify, {
      token: this.token,
      capabilities: 0,
      properties: { os: navigator.platform || "web", browser: "Spacebar Web", device: "" },
      presence: { status: "online", since: 0, activities: [], afk: false },
      compress: false,
    });
  }

  private startHeartbeat(interval: number) {
    this.stopHeartbeat();
    this.acked = true;
    const beat = () => {
      if (!this.acked) {
        // Zombied connection: force a reconnect.
        this.ws?.close(4000);
        return;
      }
      this.acked = false;
      this.send(Op.Heartbeat, this.seq);
    };
    window.setTimeout(beat, interval * Math.random());
    this.heartbeatTimer = window.setInterval(beat, interval);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer) window.clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }
}
