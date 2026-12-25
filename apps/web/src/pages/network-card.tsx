// Admin → Network (I10, D-87): what a client's firewall must open, by platform and region, and which list a client's stores in
// a country use. The addresses are typed or pasted here; they are never in the code.
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  DataTable,
  Form,
  FormMessage,
  LoadFailed,
  SelectField,
  TextArea,
  TextField,
  useI18n,
} from '@ocs/ui';
import { installerWrite, loadNetwork, type ClientSummary, type Network } from '../api.ts';
import { countryName } from '../dates.ts';
import { readNetworkLines, writeNetworkLines } from '../network-lines.ts';

const PLATFORMS = ['store', 'mall', 'footfall'] as const;
type Platform = (typeof PLATFORMS)[number];
type Outcome = Awaited<ReturnType<typeof installerWrite>> | 'failed' | 'lines';

export function NetworkCard({ clients }: { clients: readonly ClientSummary[] }) {
  const { t, language } = useI18n();
  const [data, setData] = useState<Network | 'forbidden' | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  const [list, setList] = useState({ platform: 'store' as Platform, region: '', text: '' });
  const [bad, setBad] = useState<readonly number[]>([]);
  const [saved, setSaved] = useState<Outcome | null>(null);
  const [use, setUse] = useState({ clientId: '', countryCode: '', list: '' });
  const [chosen, setChosen] = useState<Outcome | null>(null);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadNetwork().then(setData, () => {
      setData('failed');
    });
  }, [version]);
  if (data === null) return <p>{t('common.loading')}</p>;
  if (data === 'failed') return <LoadFailed onRetry={reload} />;
  if (data === 'forbidden') return <p>{t('network.noAccess')}</p>;

  const nameOf = (l: { platform: Platform; region: string }) =>
    `${t(`network.platform.${l.platform}`)} · ${l.region}`;
  const code = (id: string) => clients.find((c) => c.id === id)?.shortCode ?? id;
  const say = (o: Outcome | null) =>
    o === null ? null : (
      <FormMessage tone={o === 'ok' ? 'ok' : 'error'}>
        {o === 'lines' ? t('network.badLines', { lines: bad.join(', ') }) : t(`network.outcome.${o}`)}
      </FormMessage>
    );
  const save = async () => {
    const read = readNetworkLines(list.text);
    setBad(read.bad);
    if (read.bad.length > 0) {
      setSaved('lines');
      return;
    }
    const body = { platform: list.platform, region: list.region, lines: read.lines };
    const r = await installerWrite('network', body).catch(() => 'failed' as const);
    setSaved(r);
    if (r === 'ok') reload();
  };
  const choose = async () => {
    const l = data.lists[Number(use.list)];
    if (use.list === '' || !l) return;
    const { platform, region } = l;
    const body = { countryCode: use.countryCode.trim().toUpperCase(), platform, region };
    const path = `clients/${encodeURIComponent(use.clientId)}/network`;
    const r = await installerWrite(path, body).catch(() => 'failed' as const);
    setChosen(r);
    if (r === 'ok') reload();
  };
  return (
    <>
      <Card title={t('network.lists')}>
        <p>{t('network.intro')}</p>
        <DataTable
          caption={t('network.lists')}
          rows={data.lists}
          rowId={nameOf}
          columns={[
            { key: 'list', phone: 'title', label: t('network.list'), render: nameOf },
            {
              key: 'lines',
              wrap: true,
              label: t('network.lines'),
              render: (l) => l.lines.map((x) => `${x.ip}: ${x.ports.join(', ')}`).join(' · '),
            },
            {
              key: 'edit',
              label: t('network.edit'),
              render: (l) => (
                <Button
                  size="sm"
                  aria-label={`${t('network.edit')}: ${nameOf(l)}`}
                  onClick={() => {
                    setSaved(null);
                    setList({ platform: l.platform, region: l.region, text: writeNetworkLines(l.lines) });
                  }}
                >
                  {t('network.edit')}
                </Button>
              ),
            },
          ]}
        />
        {data.lists.length === 0 ? <p>{t('network.none')}</p> : null}
        {say(saved)}
        <Form onSubmit={save}>
          <SelectField
            id="network-platform"
            label={t('network.platform')}
            value={list.platform}
            options={PLATFORMS.map((p) => ({ value: p, label: t(`network.platform.${p}`) }))}
            onChange={(e) => {
              setList({ ...list, platform: e.currentTarget.value as Platform });
            }}
          />
          <TextField
            id="network-region"
            label={t('network.region')}
            required
            value={list.region}
            onChange={(e) => {
              setList({ ...list, region: e.currentTarget.value });
            }}
          />
          <TextArea
            id="network-text"
            label={t('network.text')}
            rows={5}
            required
            value={list.text}
            onChange={(e) => {
              setList({ ...list, text: e.currentTarget.value });
            }}
          />
          <p>{t('network.hint')}</p>
          <div>
            <Button type="submit" variant="primary">
              {t('network.save')}
            </Button>
          </div>
        </Form>
      </Card>
      <Card title={t('network.clients')}>
        <DataTable
          caption={t('network.clients')}
          rows={data.clients}
          rowId={(c) => `${c.clientId} ${c.countryCode}`}
          columns={[
            { key: 'client', label: t('network.client'), render: (c) => code(c.clientId) },
            {
              key: 'country',
              label: t('network.country'),
              render: (c) => countryName(c.countryCode, language),
            },
            { key: 'list', label: t('network.list'), render: nameOf },
          ]}
        />
        {data.clients.length === 0 ? <p>{t('network.noClients')}</p> : null}
        {say(chosen)}
        <Form onSubmit={choose}>
          <SelectField
            id="network-client"
            label={t('network.client')}
            required
            value={use.clientId}
            options={[
              { value: '', label: t('network.pick') },
              ...clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
            ]}
            onChange={(e) => {
              setUse({ ...use, clientId: e.currentTarget.value });
            }}
          />
          <TextField
            id="network-country"
            label={t('network.country')}
            required
            maxLength={2}
            value={use.countryCode}
            onChange={(e) => {
              setUse({ ...use, countryCode: e.currentTarget.value });
            }}
          />
          <SelectField
            id="network-use"
            label={t('network.list')}
            required
            value={use.list}
            options={[
              { value: '', label: t('network.pick') },
              ...data.lists.map((l, n) => ({ value: String(n), label: nameOf(l) })),
            ]}
            onChange={(e) => {
              setUse({ ...use, list: e.currentTarget.value });
            }}
          />
          <div>
            <Button type="submit" variant="primary">
              {t('network.choose')}
            </Button>
          </div>
        </Form>
      </Card>
    </>
  );
}
