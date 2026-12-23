// Files tab of a project (D-46): attach a file with its SOP-DEL-02 folder, confirm files that came from an AI agent,
// the market link or a mail, "Put in folder" to upload a confirmed file into the DingTalk project folder, and open a
// file in DingTalk by its link (DingTalk checks the person's access). Staff only. Every string is an i18n key.
import { useEffect, useState } from 'react';
import { Button, Form, FormMessage, SelectField, useI18n } from '@ocs/ui';
import { withBase } from '../base-path.ts';
import { attachFile, confirmFile, loadFiles, putInFolder, type SiteFile } from '../api.ts';
import { Day } from '../day.tsx';

/** SOP-DEL-02 §4–§5 folders / slots most files of a project go to. */
const FOLDERS = ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'] as const;
const OWNERS = ['commercial_record', 'site_proposal', 'client_quotation', 'drawing', 'other'] as const;
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';

export function SiteFiles(props: { siteId: string; fixedFolder?: (typeof FOLDERS)[number] }) {
  const { t } = useI18n();
  const [rows, setRows] = useState<SiteFile[] | 'forbidden' | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const [folder, setFolder] = useState<string>(props.fixedFolder ?? '01');
  const [owner, setOwner] = useState<string>('commercial_record');
  const [file, setFile] = useState<File | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    loadFiles(props.siteId).then(
      (r) => {
        setRows(r?.filter((row) => !props.fixedFolder || row.sopFolder === props.fixedFolder) ?? 'forbidden');
      },
      () => {
        setRows('failed');
      },
    );
  }, [props.siteId, props.fixedFolder, version]);

  const run = async (write: () => Promise<'ok' | 'forbidden' | 'invalid'>) => {
    setOutcome(null);
    try {
      const r = await write();
      setOutcome(r);
      if (r === 'ok') setVersion((v) => v + 1);
    } catch {
      setOutcome('failed');
    }
  };
  const attach = () => {
    if (!file) return Promise.resolve();
    const form = new FormData();
    form.set('file', file);
    form.set('sopFolder', props.fixedFolder ?? folder);
    form.set('ownerType', props.fixedFolder ? 'other' : owner);
    return run(() => attachFile(props.siteId, form));
  };

  if (rows === null) return <p>{t('common.loading')}</p>;
  if (rows === 'forbidden') return <p>{t('files.noAccess')}</p>;
  if (rows === 'failed') return <FormMessage tone="error">{t('files.loadFailed')}</FormMessage>;
  return (
    <>
      <p>{t('files.intro')}</p>
      {rows.length === 0 ? (
        <p>{t('files.empty')}</p>
      ) : (
        <table className="ocs-table">
          <thead>
            <tr>
              <th scope="col">{t('files.col.name')}</th>
              <th scope="col">{t('files.col.folder')}</th>
              <th scope="col">{t('files.col.version')}</th>
              <th scope="col">{t('files.col.added')}</th>
              <th scope="col">{t('files.col.dingtalk')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f.id}>
                <td>
                  {f.stored ? (
                    <a
                      href={withBase(`/api/files/${f.id}/content`)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {f.name}
                    </a>
                  ) : (
                    f.name
                  )}
                </td>
                <td>{f.sopFolder}</td>
                <td>{t('files.versionNo', { version: String(f.version) })}</td>
                <td>
                  <Day on={f.createdOn} />
                </td>
                <td>
                  {f.dingtalkUrl ? (
                    <a href={f.dingtalkUrl} target="_blank" rel="noopener noreferrer">
                      {t('files.open')}
                    </a>
                  ) : !f.confirmed ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void run(() => confirmFile(f.id))}
                    >
                      {t('files.confirm')}
                    </Button>
                  ) : f.upload === 'none' ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void run(() => putInFolder(f.id))}
                    >
                      {t('files.putInFolder')}
                    </Button>
                  ) : (
                    t(`files.upload.${f.upload}`)
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Form onSubmit={attach}>
        {/* Where the page fixes the folder (acceptance: 08), there is nothing to choose but the file. */}
        {props.fixedFolder ? null : (
          <>
            <SelectField
              id="file-owner"
              label={t('files.owner')}
              value={owner}
              options={OWNERS.map((o) => ({ value: o, label: t(`files.ownerType.${o}`) }))}
              onChange={(e) => {
                setOwner(e.currentTarget.value);
              }}
            />
            <SelectField
              id="file-folder"
              label={t('files.folder')}
              value={folder}
              options={FOLDERS.map((n) => ({ value: n, label: t(`files.sopFolder.${n}`) }))}
              onChange={(e) => {
                setFolder(e.currentTarget.value);
              }}
            />
          </>
        )}
        <label htmlFor="file-input">{t('files.file')}</label>
        <input
          id="file-input"
          type="file"
          onChange={(e) => {
            setFile(e.currentTarget.files?.[0] ?? null);
          }}
        />
        <Button type="submit" disabled={!file}>
          {t('files.attach')}
        </Button>
      </Form>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`files.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </>
  );
}
