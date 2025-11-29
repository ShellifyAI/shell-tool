export type AdapterType = "local_shell" | "openai_codex" | "claude_agent" | "custom";

export type ShellifyEvent = Record<string, unknown> & {
  type?: string;
  data?: Record<string, unknown>;
  stream?: string;
  status?: string;
  url?: string;
  filename?: string;
};

export type Artifact = {
  url?: string;
  filename?: string;
  contentType?: string;
};

export interface ShellifySummary {
  stdout: string;
  stderr: string;
  exitCode?: number;
  status?: string;
  sessionId?: string;
  artifacts: Artifact[];
}

export interface ShellifyResult {
  requestId: string;
  adapter: string;
  events: ShellifyEvent[];
  summary: ShellifySummary;
}

export interface ShellifyClientConfig {
  apiKey: string;
  baseUrl?: string;
  adapterType?: AdapterType;
  adapterConfigId?: string;
  fetchImpl?: typeof fetch;
}

export interface ExecuteOptions {
  adapterType?: AdapterType;
  adapterConfigId?: string;
  tool?: string;
  payload?: Record<string, unknown>;
  sandboxId?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export class ShellifyClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly adapterType?: AdapterType;
  private readonly adapterConfigId?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: ShellifyClientConfig) {
    if (!config?.apiKey) {
      throw new Error("ShellifyClient requires an API key");
    }
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl || "https://shellifyai.com").replace(/\/+$/, "");
    this.adapterType = config.adapterType;
    this.adapterConfigId = config.adapterConfigId;
    this.fetchImpl = config.fetchImpl || fetch;
  }

  async execute(options: ExecuteOptions): Promise<ShellifyResult> {
    const body = this.buildPayload(options);
    const response = await this.fetchImpl(new URL("/v1/execute", this.baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
      },
      body: JSON.stringify(body),
      signal: options.signal,
    });

    const payload = await this.parseJson(response);
    const events: ShellifyEvent[] = Array.isArray(payload?.events) ? payload.events : [];
    return {
      requestId: payload?.requestId ?? "",
      adapter: payload?.adapter ?? (body.adapterType || ""),
      events,
      summary: summarizeEvents(events),
    };
  }

  async *stream(options: ExecuteOptions): AsyncGenerator<ShellifyEvent, void, void> {
    const body = this.buildPayload(options);
    const response = await this.fetchImpl(new URL("/v1/execute", this.baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        Accept: "application/jsonl",
      },
      body: JSON.stringify(body),
      signal: options.signal,
    });

    if (!response.ok) {
      const message = await this.extractErrorDetail(response);
      throw new Error(message || `ShellifyAI error (${response.status})`);
    }

    if (!response.body) {
      throw new Error("ShellifyAI response had no body");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        yield parseEvent(trimmed);
      }
    }

    if (buffer.trim()) {
      yield parseEvent(buffer.trim());
    }
  }

  private buildPayload(options: ExecuteOptions): Record<string, unknown> {
    const payload = options.payload ?? {};
    const adapterType = options.adapterType || this.adapterType || "local_shell";
    const tool = options.tool || "local_shell";

    return {
      adapterType,
      tool,
      payload,
      sandboxId: options.sandboxId,
      timeoutMs: options.timeoutMs,
      adapterConfigId: options.adapterConfigId || this.adapterConfigId,
    };
  }

  private async parseJson(response: Response): Promise<any> {
    if (!response.ok) {
      const detail = await this.extractErrorDetail(response);
      throw new Error(detail || `ShellifyAI error (${response.status})`);
    }
    try {
      return await response.json();
    } catch {
      const text = await response.text().catch(() => "");
      throw new Error(text || "ShellifyAI response was not valid JSON");
    }
  }

  private async extractErrorDetail(response: Response): Promise<string> {
    const text = await response.text().catch(() => "");
    if (!text) return "";
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed?.detail === "string") return parsed.detail;
      if (typeof parsed?.error === "string") return parsed.error;
      if (typeof parsed?.message === "string") return parsed.message;
    } catch {
      // non-JSON body
    }
    return text.trim();
  }
}

function parseEvent(line: string): ShellifyEvent {
  try {
    return JSON.parse(line);
  } catch (error) {
    return { type: "error", error: `Failed to parse event: ${error}` };
  }
}

export function summarizeEvents(events: ShellifyEvent[]): ShellifySummary {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const artifacts: Artifact[] = [];
  let exitCode: number | undefined;
  let status: string | undefined;
  let sessionId: string | undefined;

  for (const event of events) {
    const data = (event.data || {}) as Record<string, unknown>;
    if (event.type === "log") {
      const value = typeof event.data === "string" ? event.data : (data as any)?.data;
      const streamName =
        typeof event.stream === "string"
          ? event.stream
          : typeof (data as any).stream === "string"
            ? (data as any).stream
            : undefined;
      if (typeof value === "string") {
        if (streamName === "stderr") {
          stderr.push(value);
        } else {
          stdout.push(value);
        }
      }
    } else if (event.type === "artifact") {
      artifacts.push({
        url: (event.url as string) || (data.url as string),
        filename: (event.filename as string) || (data.filename as string),
        contentType: data.contentType as string,
      });
    } else if (event.type === "status") {
      status = (event.status as string) || (data as any)?.status;
      const code = (data as any)?.exitCode;
      if (typeof code === "number") {
        exitCode = code;
      }
      const session = (data as any)?.sessionId;
      if (typeof session === "string") {
        sessionId = session;
      }
    }
  }

  return {
    stdout: stdout.join(""),
    stderr: stderr.join(""),
    exitCode,
    status,
    sessionId,
    artifacts,
  };
}
