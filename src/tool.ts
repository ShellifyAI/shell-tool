import { tool } from "ai";
import { z } from "zod";
import { AdapterType, ShellifyClient, ShellifyResult } from "./client";

export interface ShellifyToolOptions {
  apiKey?: string;
  baseUrl?: string;
  adapterType?: AdapterType;
  adapterConfigId?: string;
  description?: string;
  toolName?: string;
  client?: ShellifyClient;
}

export function shellifyTool(options: ShellifyToolOptions = {}) {
  const apiKey =
    options.apiKey ||
    process.env.SHELLIFYAI_API_KEY ||
    process.env.SHELLIFY_API_KEY;

  if (!apiKey && !options.client) {
    throw new Error("shellifyTool requires an API key");
  }

  const client =
    options.client ||
    new ShellifyClient({
      apiKey: apiKey!,
      baseUrl: options.baseUrl,
      adapterType: options.adapterType,
      adapterConfigId: options.adapterConfigId,
    });

  const toolName = options.toolName || "local_shell";

  const parameters = z.object({
    command: z.string().describe("Shell command to execute"),
    intent: z
      .string()
      .optional()
      .describe("Brief summary of what you're trying to accomplish"),
    sessionId: z
      .string()
      .optional()
      .describe("Reuse a session to persist files between calls"),
    workdir: z
      .string()
      .optional()
      .describe("Working directory for the command"),
    env: z
      .record(z.string())
      .optional()
      .describe("Environment variables to inject"),
    timeoutMs: z
      .number()
      .int()
      .positive()
      .optional()
      .describe("Timeout in milliseconds"),
    systemMessage: z
      .string()
      .optional()
      .describe("Custom system prompt (security guardrails are always appended)"),
  });

  type ShellifyParams = z.infer<typeof parameters>;

  return tool({
    description:
      options.description ||
      "Execute shell commands in an isolated sandbox with streaming logs and artifacts.",
    parameters,
    execute: async (args: ShellifyParams): Promise<ShellifyResult> => {
      const { command, intent, sessionId, workdir, env, timeoutMs, systemMessage } = args;
      const payload: Record<string, unknown> = {
        command,
        intent,
      };

      if (sessionId) payload.sessionId = sessionId;
      if (workdir) payload.workingDirectory = workdir;
      if (env) payload.env = env;
      if (timeoutMs) payload.timeoutMs = timeoutMs;
      if (systemMessage) payload.systemMessage = systemMessage;

      const result = await client.execute({
        adapterType: options.adapterType,
        adapterConfigId: options.adapterConfigId,
        tool: toolName,
        payload,
      });

      return result;
    },
  } as any);
}
