// Vlad, 24 Dec: an agent sees what is not filled in and answers it in one call. MCP cannot speak first, so every answer about
// a store says how many of its fields are empty (`emptyFields`), and `work_openFields_fill` takes everything a source answers.
// Each item is its own command through the kernel: its own permission, rules, transaction and audit event, so one refusal does
// not hold the others back. It takes only what a person decides afterwards (D-58); nothing here writes a record by itself.
import type { Actor } from '@ocs/contracts';
import { DomainError, type Kernel } from '@ocs/core/kernel';
import type { OperationInfo } from '@ocs/core/runtime';
import { openFields } from '@ocs/core/work';

type Runs = Pick<Kernel, 'execute' | 'read'>;
export const FILL = 'work_openFields_fill';
/** What an agent proposes and a person decides. A direct write is never taken here. */
const TAKES: ReadonlySet<string> = new Set([
  'forms.answer.propose',
  'work.proposal.create',
  'lifecycle.storeFact.record',
  'commercial.record.propose',
  'commercial.country.propose',
  'installers.quote.propose',
  'installers.document.propose',
  'shipments.shipment.propose',
]);
const MOST = 100;
interface Item {
  readonly tool: string;
  readonly input: unknown;
}
const isItem = (x: unknown): x is Item =>
  typeof x === 'object' && x !== null && 'tool' in x && typeof x.tool === 'string' && 'input' in x;
/** The items of the call, or null when it is not a list of 1 to 100 of them. Each command checks its own input. */
function itemsOf(input: unknown): readonly Item[] | null {
  const items = (input as { items?: unknown } | undefined)?.items;
  return Array.isArray(items) && items.length > 0 && items.length <= MOST && items.every(isItem)
    ? items
    : null;
}
export const fillTool = {
  name: FILL,
  title: 'work.openFields.fill',
  description:
    'Propose everything a letter, file or chat answers, for many fields and stores in one call. Each item names the tool and its input, with its source; each is checked and answered on its own. A person decides every one (changes data; recorded in the audit log)',
  inputSchema: {
    type: 'object' as const,
    properties: {
      items: {
        type: 'array',
        minItems: 1,
        maxItems: MOST,
        items: {
          type: 'object',
          properties: {
            tool: { type: 'string', description: '`tool` of the field, from work_openFields_read' },
            input: { type: 'object', description: 'the whole input of that tool, its source included' },
          },
          required: ['tool', 'input'],
        },
      },
    },
    required: ['items'],
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
};

/** The tools of this person that the call may use, by either name: with dots or underscores. */
export const fillable = (tools: ReadonlyMap<string, OperationInfo>) =>
  new Map([...tools].filter(([, o]) => TAKES.has(o.name)));

export async function fill(
  kernel: Runs,
  actor: Actor,
  allowed: ReadonlyMap<string, OperationInfo>,
  input: unknown,
) {
  // Only an agent's entries wait for a person; the same command from a person would count at once.
  if (actor.via === undefined) return { error: 'forbidden', message: `${FILL} is for AI agents` };
  const items = itemsOf(input);
  if (!items) return { error: 'validation_failed', message: 'items: a list of 1 to 100 {tool, input}' };
  const results = [];
  for (const [n, item] of items.entries()) {
    const o = allowed.get(item.tool.replaceAll('.', '_'));
    if (o?.operation.kind !== 'command') {
      results.push({
        n,
        tool: item.tool,
        ok: false,
        error: 'unknown_tool',
        message: 'not a tool for this call',
      });
      continue;
    }
    try {
      results.push({
        ...{ n, tool: item.tool, ok: true },
        result: await kernel.execute(o.operation, actor, item.input, 'mcp'),
      });
    } catch (err) {
      if (!(err instanceof DomainError)) throw err;
      results.push({ n, tool: item.tool, ok: false, error: err.code, message: err.message });
    }
  }
  return {
    accepted: results.filter((r) => r.ok).length,
    refused: results.filter((r) => !r.ok).length,
    results,
  };
}

/** The line under every answer about one store; null when nothing is empty or it cannot be read. */
export async function emptyFields(kernel: Runs, actor: Actor, siteId: unknown) {
  if (typeof siteId !== 'string') return null;
  try {
    const { stores } = await kernel.read(openFields, actor, { siteId });
    const open = (stores[0]?.fields ?? []).filter((f) => f.by === 'you' && f.waiting === 0);
    if (open.length === 0) return null;
    return {
      emptyFields: open.length,
      required: open.filter((f) => f.required).length,
      first: open.slice(0, 12).map((f) => f.label),
      next: `If a source you have answers any of these: work_openFields_read for this store, then ${FILL}.`,
    };
  } catch (err) {
    // The answer itself stands without the hint.
    if (err instanceof DomainError) return null;
    throw err;
  }
}
