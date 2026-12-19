// The guide an MCP client receives is 12-ai-agents.md Part A word for word (Vlad, 19 Dec).
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { AGENT_GUIDE } from '../agent-guide.ts';

it('agent-guide.ts is Part A of docs/ocs/12-ai-agents.md', () => {
  const doc = readFileSync(new URL('../../../../docs/ocs/12-ai-agents.md', import.meta.url), 'utf8');
  const part = doc.slice(doc.indexOf('## Part A'), doc.indexOf('## Part B')).trim();
  expect(AGENT_GUIDE).toBe(part);
});
