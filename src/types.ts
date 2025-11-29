/**
 * Core Types for ShellifyAI SDK
 *
 * This file contains all public types that are part of the SDK's API contract.
 * Changes to these types should follow semantic versioning:
 * - Adding optional fields: minor version bump
 * - Removing fields or changing types: major version bump
 */

// =============================================================================
// API Version
// =============================================================================

/**
 * Supported API versions. The SDK defaults to the latest stable version.
 * Users can override this for backwards compatibility.
 */
export type ApiVersion = "v1" | "v2";

/**
 * Default API version used when not specified.
 * This should only change in major SDK releases.
 */
export const DEFAULT_API_VERSION: ApiVersion = "v1";

// =============================================================================
// Adapter Types
// =============================================================================

/**
 * Available adapter types for command execution.
 * New adapters can be added without breaking existing code.
 */
export type AdapterType =
  | "local_shell"
  | "openai_codex"
  | "claude_agent"
  | "custom"
  | (string & {}); // Allow future adapter types without SDK update

// =============================================================================
// Event Types
// =============================================================================

/**
 * Base event structure returned during execution.
 * All events have a `type` field, with additional fields depending on type.
 */
export interface ShellifyEventBase {
  type: string;
}

/**
 * Log event - stdout/stderr output
 */
export interface ShellifyLogEvent extends ShellifyEventBase {
  type: "log";
  data?: string;
  stream?: "stdout" | "stderr";
}

/**
 * Status event - execution state changes
 */
export interface ShellifyStatusEvent extends ShellifyEventBase {
  type: "status";
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  data?: {
    exitCode?: number;
    sessionId?: string;
  };
}

/**
 * Artifact event - file created during execution
 */
export interface ShellifyArtifactEvent extends ShellifyEventBase {
  type: "artifact";
  url?: string;
  filename?: string;
  contentType?: string;
}

/**
 * Error event - execution error
 */
export interface ShellifyErrorEvent extends ShellifyEventBase {
  type: "error";
  error?: string;
  message?: string;
}

/**
 * Meta event - request metadata
 */
export interface ShellifyMetaEvent extends ShellifyEventBase {
  type: "meta";
  requestId?: string;
  adapter?: string;
}

/**
 * Union of all known event types.
 * Uses a permissive base type to handle unknown events gracefully.
 */
export type ShellifyEvent =
  | ShellifyLogEvent
  | ShellifyStatusEvent
  | ShellifyArtifactEvent
  | ShellifyErrorEvent
  | ShellifyMetaEvent
  | (ShellifyEventBase & Record<string, unknown>);

// =============================================================================
// Artifact Types
// =============================================================================

/**
 * Artifact metadata - files created during execution
 */
export interface Artifact {
  /** Signed URL to download the artifact */
  url?: string;
  /** Original filename */
  filename?: string;
  /** MIME type of the artifact */
  contentType?: string;
}

// =============================================================================
// Result Types
// =============================================================================

/**
 * Summary of execution results, parsed from events.
 */
export interface ShellifySummary {
  /** Combined stdout output */
  stdout: string;
  /** Combined stderr output */
  stderr: string;
  /** Process exit code (0 = success) */
  exitCode?: number;
  /** Final execution status */
  status?: string;
  /** Session ID for persistent sessions */
  sessionId?: string;
  /** Files created during execution */
  artifacts: Artifact[];
}

/**
 * Complete execution result returned by execute().
 */
export interface ShellifyResult {
  /** Unique request identifier for tracing */
  requestId: string;
  /** Adapter type used for execution */
  adapter: string;
  /** Raw events from execution */
  events: ShellifyEvent[];
  /** Parsed summary of execution */
  summary: ShellifySummary;
}

// =============================================================================
// Client Configuration
// =============================================================================

/**
 * Configuration options for ShellifyClient.
 */
export interface ShellifyClientConfig {
  /** API key for authentication (required) */
  apiKey: string;
  /** Base URL for API requests (default: https://shellifyai.com) */
  baseUrl?: string;
  /** API version to use (default: v1) */
  apiVersion?: ApiVersion;
  /** Default adapter type for all requests */
  adapterType?: AdapterType;
  /** Default adapter config ID for all requests */
  adapterConfigId?: string;
  /** Custom fetch implementation (for testing or custom environments) */
  fetchImpl?: typeof fetch;
}

/**
 * Options for execute() and stream() methods.
 */
export interface ExecuteOptions {
  /** Override adapter type for this request */
  adapterType?: AdapterType;
  /** Override adapter config ID for this request */
  adapterConfigId?: string;
  /** Tool name to invoke (default: local_shell) */
  tool?: string;
  /** Tool-specific payload */
  payload?: Record<string, unknown>;
  /** Target specific sandbox instance */
  sandboxId?: string;
  /** Timeout in milliseconds */
  timeoutMs?: number;
  /** AbortSignal for request cancellation */
  signal?: AbortSignal;
}

// =============================================================================
// Tool Configuration (Vercel AI SDK)
// =============================================================================

/**
 * Options for shellifyTool() factory function.
 */
export interface ShellifyToolOptions {
  /** API key (defaults to SHELLIFYAI_API_KEY env var) */
  apiKey?: string;
  /** Base URL for API requests */
  baseUrl?: string;
  /** API version to use */
  apiVersion?: ApiVersion;
  /** Default adapter type */
  adapterType?: AdapterType;
  /** Default adapter config ID */
  adapterConfigId?: string;
  /** Override tool description for the model */
  description?: string;
  /** Override tool name in schema */
  toolName?: string;
  /** Use existing client instance */
  client?: ShellifyClientInstance;
}

/**
 * ShellifyClient instance type (for dependency injection)
 */
export interface ShellifyClientInstance {
  execute(options: ExecuteOptions): Promise<ShellifyResult>;
  stream(options: ExecuteOptions): AsyncGenerator<ShellifyEvent, void, void>;
}
