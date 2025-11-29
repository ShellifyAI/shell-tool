export interface Tool {
  slug: string;
  name: string;
  description: string;
  packageName: string;
  tags?: string[];
  apiKeyEnvName?: string;
  installCommand: {
    pnpm: string;
    npm: string;
    yarn: string;
    bun: string;
  };
  codeExample: string;
  docsUrl?: string;
  apiKeyUrl?: string;
  websiteUrl?: string;
  npmUrl?: string;
}

export const shellifyToolEntry: Tool = {
  slug: "shellifyai",
  name: "ShellifyAI",
  description:
    "Execute shell commands in isolated sandboxes with streaming logs and artifact URLs. Sessions persist files across tool calls.",
  packageName: "@shellifyai/shell-tool",
  tags: ["code-execution", "sandbox", "shell"],
  apiKeyEnvName: "SHELLIFYAI_API_KEY",
  installCommand: {
    pnpm: "pnpm add @shellifyai/shell-tool",
    npm: "npm install @shellifyai/shell-tool",
    yarn: "yarn add @shellifyai/shell-tool",
    bun: "bun add @shellifyai/shell-tool",
  },
  codeExample: `import { generateText, stepCountIs } from "ai";
import { openai } from "@ai-sdk/openai";
import { shellifyTool } from "@shellifyai/shell-tool";

const { text } = await generateText({
    model: openai("gpt-5.1"),
  prompt: "Create a file called report.txt with today's date and list the directory contents.",
  tools: {
    shell: shellifyTool({
      apiKey: process.env.SHELLIFYAI_API_KEY!,
    }),
  },
  stopWhen: stepCountIs(4),
});

console.log(text);`,
  docsUrl: "https://shellifyai.com/docs",
  apiKeyUrl: "https://shellifyai.com/dashboard/projects/keys",
  websiteUrl: "https://shellifyai.com",
  npmUrl: "https://www.npmjs.com/package/@shellifyai/shell-tool",
};
