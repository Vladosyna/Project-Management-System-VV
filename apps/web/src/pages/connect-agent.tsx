// D-61: connect any AI agent in one step. Tier A — remote MCP with OAuth sign-in (D-33); tier B — the
// `npx mcp-remote` bridge for agents that only run local MCP servers; tier C — a personal token (agent-tokens.tsx).
// The snippets carry only the public MCP address; a token appears only in the one-time box after creating it.
import { useState } from 'react';
import { Button, Card, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { withBase } from '../base-path.ts';

export const mcpUrl = (): string => `${window.location.origin}${withBase('/mcp')}`;

/** The JSON most agents (Windsurf, Trae, CodeBuddy, Cline, …) accept: a local bridge to the remote server. */
export const bridgeJson = (url: string, token?: string): string =>
  JSON.stringify(
    {
      mcpServers: {
        ocs: {
          command: 'npx',
          args: [
            '-y',
            'mcp-remote',
            url,
            ...(token ? ['--header', 'Authorization:Bearer ${OCS_TOKEN}'] : []),
          ],
          ...(token ? { env: { OCS_TOKEN: token } } : {}),
        },
      },
    },
    null,
    2,
  );

const toBase64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

export function CopyBlock({ text, label }: { text: string; label: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <div className="ocs-copy">
      <pre aria-label={label}>{text}</pre>
      <Button
        type="button"
        onClick={() => {
          void navigator.clipboard.writeText(text).then(() => {
            setCopied(true);
          });
        }}
      >
        {copied ? t('connect.copied') : t('connect.copy')}
      </Button>
    </div>
  );
}

interface Way {
  readonly id: string;
  readonly name: string;
  readonly how: MessageKey;
  readonly code?: (url: string) => string;
  readonly link?: (url: string) => string;
}

const WAYS: readonly Way[] = [
  { id: 'claude', name: 'Claude (claude.ai, Desktop, mobile)', how: 'connect.how.claude' },
  { id: 'chatgpt', name: 'ChatGPT', how: 'connect.how.chatgpt' },
  {
    id: 'claude-code',
    name: 'Claude Code',
    how: 'connect.how.terminal',
    code: (url) => `claude mcp add --transport http ocs ${url}`,
  },
  {
    id: 'cursor',
    name: 'Cursor',
    how: 'connect.how.link',
    link: (url) =>
      `cursor://anysphere.cursor-deeplink/mcp/install?name=OCS&config=${encodeURIComponent(toBase64(JSON.stringify({ url })))}`,
  },
  {
    id: 'vscode',
    name: 'VS Code (Copilot)',
    how: 'connect.how.link',
    link: (url) =>
      `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: 'ocs', type: 'http', url }))}`,
  },
  {
    id: 'bridge',
    name: 'Windsurf, Trae, CodeBuddy, Cline, …',
    how: 'connect.how.bridge',
    code: (url) => bridgeJson(url),
  },
];

export function ConnectAgent() {
  const { t } = useI18n();
  const url = mcpUrl();
  return (
    <Card>
      <h2>{t('connect.title')}</h2>
      <p>{t('connect.intro')}</p>
      <CopyBlock text={url} label={t('connect.address')} />
      {WAYS.map((w) => (
        <details key={w.id} className="ocs-connect">
          <summary>{w.name}</summary>
          <p>{t(w.how)}</p>
          {w.link ? <a href={w.link(url)}>{t('connect.install', { app: w.name })}</a> : null}
          {w.code ? <CopyBlock text={w.code(url)} label={w.name} /> : null}
        </details>
      ))}
      <p>{t('connect.noOauth')}</p>
    </Card>
  );
}
