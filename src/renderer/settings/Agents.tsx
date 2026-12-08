import { memo, useCallback, useEffect, useState } from 'react';
import type { AgentId } from '@shared/types';
import { useT, type MessageKey } from '../i18n';
import { AGENTS, PORT_MAX, PORT_MIN, curlSnippet, powershellSnippet } from './helpers';
import { ConfirmDialog, NumberField, Section, Toggle, useCtx } from './ui';

const TEST_EVENT_KEYS = {
  thinking: 'agents.test.thinking',
  done: 'agents.test.done',
  error: 'agents.test.error',
} as const satisfies Record<string, MessageKey>;

type Status = Record<string, { installed: boolean; path: string }>;
interface Pending {
  id: AgentId;
  name: string;
  action: 'install' | 'uninstall';
  file: string;
}

export const AgentsTab = memo(function AgentsTab() {
  const { settings, save, bridge, toast } = useCtx();
  const t = useT();
  const [status, setStatus] = useState<Status>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const port = settings.agents.port;

  const refresh = useCallback(() => {
    bridge.agentStatus().then(setStatus, () => toast(t('agents.statusFailed'), false));
  }, [bridge, toast, t]);
  useEffect(refresh, [refresh]);

  const run = (p: Pending): void => {
    setPending(null);
    setBusy(p.id);
    const call = p.action === 'install' ? bridge.installAgent(p.id) : bridge.uninstallAgent(p.id);
    const report = (ok: boolean, text: string): void => {
      setResult({ ok, text: t('agents.result', { name: p.name, text }) });
      toast(text, ok);
    };
    call
      .then(
        (r) => report(r.ok, r.message || t(r.ok ? 'agents.done' : 'agents.failed')),
        // Tauri rejects with the command's error as a plain string, not an Error.
        (e: unknown) =>
          report(
            false,
            typeof e === 'string' ? e : e instanceof Error ? e.message : t('agents.failed'),
          ),
      )
      .finally(() => {
        setBusy(null);
        refresh();
      });
  };

  const sendTest = (type: 'thinking' | 'done' | 'error'): void => {
    bridge.testEvent(type).then(
      () => toast(t('agents.testSent', { type: t(TEST_EVENT_KEYS[type]) })),
      () => toast(t('agents.testFailed'), false),
    );
  };

  return (
    <Section title={t('agents.title')} intro={t('agents.intro')}>
      <Toggle
        label={t('agents.enable')}
        hint={t('agents.enable.hint')}
        checked={settings.agents.enabled}
        onChange={(on) => save((s) => ({ agents: { ...s.agents, enabled: on } }))}
      />
      <NumberField
        label={t('agents.port')}
        hint={t('agents.port.hint')}
        value={port}
        min={PORT_MIN}
        max={PORT_MAX}
        onCommit={(n) => save((s) => ({ agents: { ...s.agents, port: n } }))}
      />

      <p className="hint">{t('agents.installHint')}</p>
      <table className="table">
        <caption className="sr">{t('agents.table.caption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('agents.col.agent')}</th>
            <th scope="col">{t('agents.col.status')}</th>
            <th scope="col">
              <span className="sr">{t('agents.col.action')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {AGENTS.map((a) => {
            const st = status[a.id];
            const installed = !!st?.installed;
            const isGeneric = a.id === 'generic';
            return (
              <tr key={a.id}>
                <th scope="row">{a.name}</th>
                <td>
                  {isGeneric ? (
                    <span className="status manual">{t('agents.status.manual')}</span>
                  ) : (
                    <span className={installed ? 'status ok' : 'status'}>
                      {t(installed ? 'agents.status.installed' : 'agents.status.notInstalled')}
                    </span>
                  )}
                </td>
                <td className="ta-right">
                  {!isGeneric && (
                    <button
                      type="button"
                      className={installed ? 'btn' : 'btn primary'}
                      disabled={busy === a.id}
                      aria-label={t(installed ? 'agents.uninstallLabel' : 'agents.installLabel', {
                        name: a.name,
                      })}
                      onClick={() =>
                        setPending({
                          id: a.id,
                          name: a.name,
                          action: installed ? 'uninstall' : 'install',
                          file: st?.path || (a.fileKey ? t(a.fileKey) : a.file),
                        })
                      }
                    >
                      {t(installed ? 'agents.uninstall' : 'agents.install')}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {result && (
        <p
          className={result.ok ? 'status ok' : 'status bad'}
          role="status"
          data-testid="agent-result"
        >
          {result.text}
        </p>
      )}

      <h3>{t('agents.testHeading')}</h3>
      <div className="actions">
        {(['thinking', 'done', 'error'] as const).map((type) => (
          <button key={type} type="button" className="btn" onClick={() => sendTest(type)}>
            {t(TEST_EVENT_KEYS[type])}
          </button>
        ))}
      </div>

      <details className="snippet">
        <summary>{t('agents.manual.summary')}</summary>
        <p className="hint">{t('agents.manual.hint')}</p>
        <h4>{t('agents.manual.curl')}</h4>
        <pre tabIndex={0}>{curlSnippet(port)}</pre>
        <h4>PowerShell</h4>
        <pre tabIndex={0}>{powershellSnippet(port)}</pre>
      </details>

      <ConfirmDialog
        open={pending !== null}
        title={
          pending
            ? t(
                pending.action === 'install'
                  ? 'agents.dialog.installTitle'
                  : 'agents.dialog.uninstallTitle',
                {
                  name: pending.name,
                },
              )
            : ''
        }
        confirmLabel={t(
          pending?.action === 'install'
            ? 'agents.dialog.installConfirm'
            : 'agents.dialog.uninstallConfirm',
        )}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && run(pending)}
        body={
          pending && (
            <>
              <p>
                {t(
                  pending.action === 'install'
                    ? 'agents.dialog.installBody'
                    : 'agents.dialog.uninstallBody',
                )}
              </p>
              <p>
                <code>{pending.file}</code>
              </p>
            </>
          )
        }
      />
    </Section>
  );
});
