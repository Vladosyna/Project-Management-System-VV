// A workbook the market filled in and sent back (MI-6, E10): choose the file, see per store what it would change next to
// the answer now, tick what to save. Nothing is stored before "Save"; what could not be read is listed.
import { useRef, useState } from 'react';
import { Button, FormMessage, StatusChip, useI18n } from '@ocs/ui';
import {
  changeKey,
  compareMarketWorkbook,
  firstChoice,
  saveMarketWorkbook,
  type WorkbookComparison,
  type WorkbookFailure,
} from '../market-workbook.ts';

export function MarketWorkbook(props: { clientId: string; countryCode: string; onSaved: () => void }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState('');
  const [found, setFound] = useState<WorkbookComparison | WorkbookFailure | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [result, setResult] = useState<{ saved: number; refused: string[] } | null>(null);
  const read = async (file: File) => {
    setBusy(true);
    setResult(null);
    const r = await compareMarketWorkbook(props.clientId, props.countryCode, file).catch(
      () => 'failed' as const,
    );
    setFileName(file.name);
    setFound(r);
    setChosen(typeof r === 'string' ? new Set() : firstChoice(r));
    setBusy(false);
  };
  const save = async (comparison: WorkbookComparison) => {
    setBusy(true);
    const r = await saveMarketWorkbook(comparison, chosen, fileName);
    setResult(r);
    setFound(null);
    setBusy(false);
    if (r.saved > 0) props.onSaved();
  };
  const toggle = (key: string) => {
    setChosen((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };
  return (
    <div className="ocs-stack">
      <div>
        <input
          ref={input}
          type="file"
          hidden
          accept=".xlsx"
          aria-label={t('workbook.load')}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = ''; // the same file can be chosen again after a correction
            if (file) void read(file);
          }}
        />
        <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>
          {t('workbook.load')}
        </Button>{' '}
        {t('workbook.hint')}
      </div>
      {typeof found === 'string' ? <FormMessage tone="error">{t(`workbook.${found}`)}</FormMessage> : null}
      {found && typeof found !== 'string' ? (
        <section aria-label={t('workbook.title', { file: fileName })} className="ocs-stack">
          <h4>{t('workbook.title', { file: fileName })}</h4>
          {found.stores.length === 0 ? <p>{t('workbook.nothing')}</p> : null}
          {found.stores.map((s) => (
            <fieldset key={s.requestId} className="ocs-stack">
              <legend>
                {s.projectId} · {s.store} · {s.form}
              </legend>
              {s.changes.map((c) => {
                const key = changeKey(s, c);
                return (
                  <label key={c.field}>
                    <input
                      type="checkbox"
                      checked={chosen.has(key)}
                      onChange={() => {
                        toggle(key);
                      }}
                    />{' '}
                    <strong>{c.label}:</strong> {c.from === '' ? '—' : c.from} → {c.to}{' '}
                    {c.newer ? <StatusChip tone="risk">{t('workbook.newer')}</StatusChip> : null}
                  </label>
                );
              })}
            </fieldset>
          ))}
          {found.problems.length > 0 ? (
            <div>
              <strong>{t('workbook.problems', { n: String(found.problems.length) })}</strong>
              <ul>
                {found.problems.map((p, n) => (
                  <li key={n}>
                    {[p.projectId ?? p.sheet, p.question, p.text].filter(Boolean).join(' · ')}:{' '}
                    {t(`workbook.why.${p.why}`)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div>
            {found.stores.length > 0 ? (
              <Button disabled={busy || chosen.size === 0} onClick={() => void save(found)}>
                {t('workbook.save', { n: String(chosen.size) })}
              </Button>
            ) : null}{' '}
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setFound(null);
              }}
            >
              {t('workbook.close')}
            </Button>
          </div>
        </section>
      ) : null}
      {result ? (
        <FormMessage tone={result.refused.length > 0 ? 'error' : 'ok'}>
          {t('workbook.saved', { n: String(result.saved) })}{' '}
          {result.refused.length > 0 ? t('workbook.refused', { stores: result.refused.join(', ') }) : null}
        </FormMessage>
      ) : null}
    </div>
  );
}
