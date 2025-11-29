# @shellifyai/shell-tool

Lightweight Node client and Vercel AI SDK tool for the ShellifyAI execution API.

ShellifyAI runs shell commands and agent adapters in isolated sandboxes. The API key already encodes the project, so you only pass the key.

## Install

```bash
pnpm add @shellifyai/shell-tool
# or npm i @shellifyai/shell-tool
```

## Basic client

```typescript
import { ShellifyClient } from "@shellifyai/shell-tool";

const client = new ShellifyClient({
  apiKey: process.env.SHELLIFYAI_API_KEY!,
});

const result = await client.execute({
  tool: "local_shell",
  payload: { command: "echo hello" },
});

console.log(result.requestId, result.summary?.stdout);
```

## Stream events

```typescript
for await (const event of client.stream({
  tool: "local_shell",
  payload: { command: "ls -la" },
})) {
  console.log(event);
}
```

## Vercel AI SDK tool

```typescript
import { generateText, stepCountIs } from "ai";
import { openai } from "@ai-sdk/openai";
import { shellifyTool } from "@shellifyai/shell-tool";

const { text } = await generateText({
  model: openai("gpt-4.1"),
  prompt: "List files in the repo",
  tools: {
    shell: shellifyTool({ apiKey: process.env.SHELLIFYAI_API_KEY! }),
  },
  stopWhen: stepCountIs(3),
});

console.log(text);
```

## Configuration

| Option | Purpose | Default |
| --- | --- | --- |
| `apiKey` | Project API key (required) | — |
| `baseUrl` | Shellify endpoint | `https://shellifyai.com` |
| `adapterType` | Override adapter type | `local_shell` |
| `adapterConfigId` | Use a specific adapter config | project default |

The package ships TypeScript types and works in Node 18+ or edge runtimes with `fetch`.
