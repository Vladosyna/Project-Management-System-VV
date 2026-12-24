// Admin → Partners: the countries an installer works in, beside the one it is registered in. Typed as two-letter codes in
// one line, so many can be added at once; the names below show what was understood.
import { useState } from 'react';
import { Button, Form, SelectField, TextField, useI18n } from '@ocs/ui';
import type { Partner } from '../api.ts';
import { countryName } from '../dates.ts';
import { FormButton } from '../form-button.tsx';

export function PartnerCountries(props: {
  partners: readonly Partner[];
  save: (path: string, body: Record<string, string[]>) => Promise<boolean>;
}) {
  const { t, language } = useI18n();
  const [form, setForm] = useState({ partnerId: '', text: '' });
  const words = form.text
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter(Boolean);
  const understood = words.every((w) => w.length === 2 && countryName(w, language) !== w);
  return (
    <FormButton label={t('partners.countries')}>
      {(close) => (
        <Form
          onSubmit={async () => {
            const path = `partners/${encodeURIComponent(form.partnerId)}/countries`;
            if (!(await props.save(path, { countries: words }))) return;
            setForm({ partnerId: '', text: '' });
            close();
          }}
        >
          <SelectField
            id="partner-works"
            label={t('partners.speakCompany')}
            value={form.partnerId}
            options={[
              { value: '', label: '—' },
              ...props.partners.map((p) => ({ value: p.id, label: p.realName })),
            ]}
            onChange={(e) => {
              const id = e.currentTarget.value;
              const codes = props.partners.find((p) => p.id === id)?.workCountries ?? [];
              setForm({ partnerId: id, text: codes.join(', ') });
            }}
          />
          <TextField
            id="partner-countries"
            label={t('partners.worksIn')}
            hint={t('partners.countriesHint')}
            value={form.text}
            onChange={(e) => {
              setForm({ ...form, text: e.currentTarget.value });
            }}
          />
          {words.length > 0 ? (
            <p role="status">
              {words.map((w) => (w.length === 2 ? countryName(w, language) : w)).join(', ')}
            </p>
          ) : null}
          <Button type="submit" variant="secondary" disabled={!form.partnerId || !understood}>
            {t('partners.saveCountries')}
          </Button>
        </Form>
      )}
    </FormButton>
  );
}
