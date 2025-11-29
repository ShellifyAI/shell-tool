/**
 * ShellifyAI Client
 *
 * Low-level client for the ShellifyAI execution API.
 * Use this for direct API access without Vercel AI SDK integration.
 */

import {
  AdapterType,
  ApiVersion,
  Artifact,
  DEFAULT_API_VERSION,
  ExecuteOptions,
  ShellifyClientConfig,
  ShellifyEvent,
  ShellifyResult,
  ShellifySummary,
} from "./types";

// Re-export types for backwards compatibility
export type {
  AdapterType,
  ApiVersion,
  Artifact,
  ExecuteOptions,
  ShellifyClientConfig,
  ShellifyEvent,
  ShellifyResult,
  ShellifySummary,
};
export { DEFAULT_API_VERSION };

/**
 * Default base URL for ShellifyAI API
 */
const DEFAULT_BASE_URL = "https://shellifyai.com";

/**
 * ShellifyAI API client for executing commands in sandboxed environments.
 *
 * @example
 * ```typescript
 * const client = new ShellifyClient({
 *   apiKey: process.env.SHELLIFYAI_API_KEY!,
 * });
 *
 * const result = await client.execute({
 *   payload: { command: "echo hello" },
 * });
 * console.log(result.summary.stdout);
 * ```
 */
export class ShellifyClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly apiVersion: ApiVersion;
  private readonly adapterType?: AdapterType;
  private readonly adapterConfigId?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: ShellifyClientConfig) {
    if (!config?.apiKey) {
      throw new Error("ShellifyClient requires an API key");
    }
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.apiVersion = config.apiVersion || DEFAULT_API_VERSION;
    this.adapterType = config.adapterType;
    this.adapterConfigId = config.adapterConfigId;
    this.fetchImpl = config.fetchImpl || fetch;
  }

  /**
   * Execute a command and return the complete result.
   *
   * @param options - Execution options including payload
   * @returns Promise resolving to execution result with summary
   */
  async execute(options: ExecuteOptions = {}): Promise<ShellifyResult> {
    const body = this.buildPayload(options);
    const response = await this.fetchImpl(this.buildUrl(), {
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

  /**
   * Execute a command and stream events as they arrive.
   *
   * @param options - Execution options including payload
   * @yields ShellifyEvent objects as they arrive from the server
   *
   * @example
   * ```typescript
   * for await (const event of client.stream({ payload: { command: "ls -la" } })) {
   *   if (event.type === "log") {
   *     console.log(event.data);
   *   }
   * }
   * ```
   */
  async *stream(options: ExecuteOptions = {}): AsyncGenerator<ShellifyEvent, void, void> {
    const body = this.buildPayload(options);
    const response = await this.fetchImpl(this.buildUrl(), {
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

    try {
      while (true) {
        // Check if request was aborted
        if (options.signal?.aborted) {
          yield { type: "error", error: "Request aborted" };
          break;
        }

        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const event = parseEvent(trimmed);
          yield event;
          // If we received an error event, continue streaming but mark it
          if (event.type === "error") {
            // Don't break - let the stream continue to get any remaining events
          }
        }
      }

      // Process any remaining data in the buffer
      if (buffer.trim()) {
        yield parseEvent(buffer.trim());
      }
    } catch (error) {
      // Handle stream errors gracefully
      if (error instanceof Error) {
        if (error.name === "AbortError") {
          yield { type: "error", error: "Request aborted" };
        } else {
          yield { type: "error", error: `Stream error: ${error.message}` };
        }
      } else {
        yield { type: "error", error: `Stream error: ${String(error)}` };
      }
    } finally {
      // Always release the reader lock
      try {
        reader.releaseLock();
      } catch {
        // Ignore errors during cleanup
      }
    }
  }

  /**
   * Build the API endpoint URL based on version.
   */
  private buildUrl(): URL {
    return new URL(`/${this.apiVersion}/execute`, this.baseUrl);
  }

  /**
   * Build the request payload from options.
   */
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

  /**
   * Parse JSON response with error handling.
   */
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

  /**
   * Extract error details from response body.
   */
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

/**
 * Parse a single JSON line into an event object.
 */
function parseEvent(line: string): ShellifyEvent {
  try {
    return JSON.parse(line);
  } catch (error) {
    return { type: "error", error: `Failed to parse event: ${error}` };
  }
}

/**
 * Summarize a list of events into a result summary.
 *
 * This function is exported for advanced use cases where you need to
 * manually process events.
 */
export function summarizeEvents(events: ShellifyEvent[]): ShellifySummary {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const artifacts: Artifact[] = [];
  let exitCode: number | undefined;
  let status: string | undefined;
  let sessionId: string | undefined;

  for (const event of events) {
    const data = (event as any).data || {};
    if (event.type === "log") {
      const value = typeof data === "string" ? data : data?.data;
      const streamName =
        typeof (event as any).stream === "string"
          ? (event as any).stream
          : typeof data.stream === "string"
            ? data.stream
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
        url: (event as any).url || data.url,
        filename: (event as any).filename || data.filename,
        contentType: data.contentType,
      });
    } else if (event.type === "status") {
      status = (event as any).status || data?.status;
      const code = data?.exitCode;
      if (typeof code === "number") {
        exitCode = code;
      }
      const session = data?.sessionId;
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
