/**
 * @shellifyai/shell-tool
 *
 * Node client and Vercel AI SDK tool for ShellifyAI's secure runtime API.
 *
 * @example Basic Client Usage
 * ```typescript
 * import { ShellifyClient } from "@shellifyai/shell-tool";
 *
 * const client = new ShellifyClient({
 *   apiKey: process.env.SHELLIFYAI_API_KEY!,
 * });
 *
 * const result = await client.execute({
 *   payload: { command: "echo hello" },
 * });
 * console.log(result.summary.stdout);
 * ```
 *
 * @example Vercel AI SDK Integration
 * ```typescript
 * import { generateText, stepCountIs } from "ai";
 * import { openai } from "@ai-sdk/openai";
 * import { shellifyTool } from "@shellifyai/shell-tool";
 *
 * const { text } = await generateText({
 *   model: openai("gpt-5.1"),
 *   prompt: "Create hello.py and run it",
 *   tools: {
 *     shell: shellifyTool({ apiKey: process.env.SHELLIFYAI_API_KEY! }),
 *   },
 *   stopWhen: stepCountIs(5),
 * });
 * ```
 *
 * @packageDocumentation
 */

// =============================================================================
// Types (from types.ts)
// =============================================================================
export type {
  // API version
  ApiVersion,
  // Adapter types
  AdapterType,
  // Event types
  ShellifyEvent,
  ShellifyEventBase,
  ShellifyLogEvent,
  ShellifyStatusEvent,
  ShellifyArtifactEvent,
  ShellifyErrorEvent,
  ShellifyMetaEvent,
  // Result types
  Artifact,
  ShellifySummary,
  ShellifyResult,
  // Configuration types
  ShellifyClientConfig,
  ExecuteOptions,
  ShellifyToolOptions,
  ShellifyClientInstance,
} from "./types";

export { DEFAULT_API_VERSION } from "./types";

// =============================================================================
// Client (from client.ts)
// =============================================================================
export { ShellifyClient, summarizeEvents } from "./client";

// =============================================================================
// Vercel AI SDK Tool (from tool.ts)
// =============================================================================
export { shellifyTool, shellifyToolWithVersion } from "./tool";
