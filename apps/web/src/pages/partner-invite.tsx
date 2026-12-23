// PC AC1 (D-83): a director or admin invites a person of an installer company. OCS shows the link once and e-mails it when mail
// is set up (D-73). While external access is closed the server issues no link.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import { FormButton } from '../form-button.tsx';
import { invitePartnerUser, type Partner } from '../api.ts';

type Result = Awaited<ReturnType<typeof invitePartnerUser>>;

export function PartnerInvite({ partners }: { partners: readonly Partner[] }) {
  const { t } = useI18n();
  const [partnerId, setPartnerId] = useState('');
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<Result | 'failed' | null>(null);
  return (
    <FormButton label={t('partners.invite')}>
      {() => (
        <>
          <p>{t('partners.inviteIntro')}</p>
          <Form
            onSubmit={async () => {
              const r = await invitePartnerUser(partnerId, email.trim()).catch(() => 'failed' as const);
              setResult(r);
              if (typeof r === 'object') setEmail('');
            }}
          >
            <SelectField
              id="partner-invite-company"
              label={t('partners.inviteCompany')}
              value={partnerId}
              options={[
                { value: '', label: '—' },
                ...partners.map((p) => ({ value: p.id, label: p.realName })),
              ]}
              onChange={(e) => {
                setPartnerId(e.currentTarget.value);
              }}
            />
            <TextField
              id="partner-invite-email"
              label={t('partners.inviteEmail')}
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.currentTarget.value);
              }}
            />
            <Button type="submit" variant="secondary" disabled={!partnerId || !email.trim()}>
              {t('partners.inviteSend')}
            </Button>
          </Form>
          {typeof result === 'string' ? (
            <FormMessage tone="error">{t(`partners.inviteOutcome.${result}`)}</FormMessage>
          ) : null}
          {result && typeof result === 'object' ? (
            <div>
              <div className="ocs-board__meta">
                {t(result.emailed ? 'users.linkEmailed' : 'users.inviteLink')}
              </div>
              <div className="ocs-secret">{result.link}</div>
            </div>
          ) : null}
        </>
      )}
    </FormButton>
  );
}
