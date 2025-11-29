import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shellifyTool } from '../dist/index.cjs';

function clearEnv() {
  delete process.env.SHELLIFYAI_API_KEY;
  delete process.env.SHELLIFY_API_KEY;
}

test('shellifyTool throws when no API key provided', () => {
  clearEnv();
  assert.throws(() => shellifyTool(), /requires an API key/);
});

test('shellifyTool uses SHELLIFYAI_API_KEY env', () => {
  clearEnv();
  process.env.SHELLIFYAI_API_KEY = 'test_key';
  const tool = shellifyTool();
  assert.ok(tool, 'tool should be created when env key is set');
  clearEnv();
});
