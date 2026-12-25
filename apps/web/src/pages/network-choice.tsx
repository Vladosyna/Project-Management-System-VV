// I10 (D-87): which firewall list a client's stores in a country use, chosen where the gap shows: on the site page for the
// installer. The lists themselves are kept in Admin → Network. Shows nothing to a role that may not read them.
import { useEffect, useState } from 'react';
import { Button, Form, FormMessage, SelectField, useI18n } from '@ocs/ui';
import { installerWrite, loadNetwork, type Network } from '../api.ts';

export function NetworkChoice(props: { clientId: string; countryCode: string; onDone: () => void }) {
  const { t } = useI18n();
  const [lists, setLists] = useState<Network['lists'] | null>(null);
  const [chosen, setChosen] = useState('');
  const [failed, setFailed] = useState<
    Exclude<Awaited<ReturnType<typeof installerWrite>>, 'ok'> | 'failed'
  >();
  useEffect(() => {
    loadNetwork().then(
      (n) => {
        setLists(n === 'forbidden' ? null : n.lists);
      },
      () => {
        setFailed('failed');
      },
    );
  }, []);
  const save = async () => {
    const list = lists?.[Number(chosen)];
    if (chosen === '' || !list) return;
    const { platform, region } = list;
    const body = { countryCode: props.countryCode, platform, region };
    const path = `clients/${encodeURIComponent(props.clientId)}/network`;
    const r = await installerWrite(path, body).catch(() => 'failed' as const);
    if (r === 'ok') props.onDone();
    else setFailed(r);
  };
  if (lists?.length === 0) return <p>{t('network.none')}</p>;
  return (
    <>
      {failed ? <FormMessage tone="error">{t(`network.outcome.${failed}`)}</FormMessage> : null}
      {lists ? (
        <Form onSubmit={save}>
          <SelectField
            id="network-choice"
            label={t('network.choice', { country: props.countryCode })}
            required
            value={chosen}
            options={[
              { value: '', label: t('network.pick') },
              ...lists.map((l, n) => ({
                value: String(n),
                label: `${t(`network.platform.${l.platform}`)} · ${l.region}`,
              })),
            ]}
            onChange={(e) => {
              setChosen(e.currentTarget.value);
            }}
          />
          <div>
            <Button type="submit">{t('network.choose')}</Button>
          </div>
        </Form>
      ) : null}
    </>
  );
}
