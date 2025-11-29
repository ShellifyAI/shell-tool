/**
 * Vercel AI SDK Tool Integration
 *
 * Factory function for creating a shellifyTool compatible with the Vercel AI SDK.
 * This is the recommended way to use ShellifyAI with generateText/streamText.
 */

import { tool } from "ai";
import { z } from "zod";
import { ShellifyClient } from "./client";
import type { ShellifyResult, ShellifyToolOptions, ApiVersion } from "./types";

// Re-export tool options type for convenience
export type { ShellifyToolOptions };

/**
 * Create a ShellifyAI tool for use with Vercel AI SDK.
 *
 * The tool automatically handles:
 * - API authentication
 * - Command execution in sandboxed environments
 * - Result parsing and summarization
 *
 * @example
 * ```typescript
 * import { generateText, stepCountIs } from "ai";
 * import { openai } from "@ai-sdk/openai";
 * import { shellifyTool } from "@shellifyai/shell-tool";
 *
 * const { text } = await generateText({
 *   model: openai("gpt-5.1"),
 *   prompt: "Create a Python script that prints hello world and run it",
 *   tools: {
 *     shell: shellifyTool({
 *       apiKey: process.env.SHELLIFYAI_API_KEY!,
 *     }),
 *   },
 *   stopWhen: stepCountIs(5),
 * });
 * ```
 *
 * @param options - Configuration options
 * @returns A tool compatible with Vercel AI SDK
 */
export function shellifyTool(options: ShellifyToolOptions = {}) {
  const apiKey =
    options.apiKey ||
    process.env.SHELLIFYAI_API_KEY ||
    process.env.SHELLIFY_API_KEY; // Legacy fallback

  if (!apiKey && !options.client) {
    throw new Error(
      "shellifyTool requires an API key. Set SHELLIFYAI_API_KEY env var or pass apiKey option."
    );
  }

  const client =
    options.client ||
    new ShellifyClient({
      apiKey: apiKey!,
      baseUrl: options.baseUrl,
      apiVersion: options.apiVersion,
      adapterType: options.adapterType,
      adapterConfigId: options.adapterConfigId,
    });

  const toolName = options.toolName || "local_shell";

  // Define the tool schema with Zod
  // This schema defines what parameters the AI model can pass to the tool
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

      // Build the payload for the API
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
  } as any); // Cast needed due to Vercel AI SDK type constraints
}

// =============================================================================
// Convenience Factories for Common Use Cases (Future API v2+)
// =============================================================================

/**
 * Create a tool with a specific API version.
 * Useful for testing new API versions or maintaining backwards compatibility.
 *
 * @example
 * ```typescript
 * // Use v2 API when available
 * const tool = shellifyToolWithVersion("v2", { apiKey: "..." });
 * ```
 */
export function shellifyToolWithVersion(
  version: ApiVersion,
  options: Omit<ShellifyToolOptions, "apiVersion"> = {}
) {
  return shellifyTool({ ...options, apiVersion: version });
}
