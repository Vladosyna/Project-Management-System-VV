// Admin: users and their roles (Vlad, 8 Dec). An admin ticks the staff roles of a person and saves; a removed role
// is revoked, never deleted, and the change is in the audit. The last admin cannot lose the role.
import { useEffect, useState } from 'react';
import { staffRoles } from '@ocs/contracts';
import { Button, Card, FormMessage, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  inviteStaff,
  loadUsers,
  resetUserAccess,
  saveUserRoles,
  type IssuedLink,
  type UserWithRoles,
} from '../api.ts';

function UserRow(props: { user: UserWithRoles; onSaved: () => void }) {
  const { t } = useI18n();
  const [roles, setRoles] = useState<string[]>(props.user.roles);
  const [error, setError] = useState(false);
  const [reset, setReset] = useState<IssuedLink | 'failed' | null>(null);
  const changed = [...roles].sort().join() !== [...props.user.roles].sort().join();
  return (
    <tr>
      <td>
        {props.user.name}
        <div className="ocs-board__meta">{props.user.email}</div>
      </td>
      <td>
        {staffRoles.map((r) => (
          <label key={r}>
            <input
              type="checkbox"
              checked={roles.includes(r)}
              onChange={(e) => {
                setRoles(e.target.checked ? [...roles, r] : roles.filter((x) => x !== r));
              }}
            />{' '}
            {t(`role.${r}` as MessageKey)}{' '}
          </label>
        ))}
        {error ? <FormMessage tone="error">{t('users.failed')}</FormMessage> : null}
      </td>
      <td>
        <Button
          type="button"
          disabled={!changed || roles.length === 0}
          aria-label={`${t('users.save')}: ${props.user.name}`}
          onClick={() => {
            setError(false);
            void saveUserRoles(props.user.id, roles).then(
              (r) => {
                if (r === 'ok') props.onSaved();
                else setError(true);
              },
              () => {
                setError(true);
              },
            );
          }}
        >
          {t('users.save')}
        </Button>{' '}
        <Button
          type="button"
          variant="secondary"
          aria-label={`${t('users.reset')}: ${props.user.name}`}
          onClick={() => {
            void resetUserAccess(props.user.id).then((r) => {
              setReset(r ?? 'failed');
            });
          }}
        >
          {t('users.reset')}
        </Button>
        {reset === 'failed' ? <FormMessage tone="error">{t('users.resetFailed')}</FormMessage> : null}
        {reset && reset !== 'failed' ? (
          <div>
            <div className="ocs-board__meta">
              {t(reset.emailed ? 'users.linkEmailed' : 'users.resetLink')}
            </div>
            <div className="ocs-secret" data-testid="reset-link">
              {reset.link}
            </div>
          </div>
        ) : null}
      </td>
    </tr>
  );
}

/** Vlad (22 Dec): invite a person by email and roles; OCS shows the link once and e-mails it when mail is set up (D-73). */
function InviteForm(props: { onDone: () => void }) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [roles, setRoles] = useState<string[]>(['pm']);
  const [result, setResult] = useState<IssuedLink | 'forbidden' | 'invalid' | null>(null);
  return (
    <form
      aria-labelledby="invite-title"
      onSubmit={(e) => {
        e.preventDefault();
        setResult(null);
        void inviteStaff(email.trim(), roles).then(
          (r) => {
            setResult(r === 'ok' ? 'invalid' : r);
            if (typeof r === 'object') props.onDone();
          },
          () => {
            setResult('invalid');
          },
        );
      }}
    >
      <h3 id="invite-title">{t('users.invite')}</h3>
      <label htmlFor="invite-email">{t('users.inviteEmail')}</label>{' '}
      <input
        id="invite-email"
        type="email"
        required
        value={email}
        onChange={(e) => {
          setEmail(e.currentTarget.value);
        }}
      />
      <fieldset>
        <legend>{t('users.roles')}</legend>
        {staffRoles.map((r) => (
          <label key={r}>
            <input
              type="checkbox"
              checked={roles.includes(r)}
              onChange={(e) => {
                setRoles(e.target.checked ? [...roles, r] : roles.filter((x) => x !== r));
              }}
            />{' '}
            {t(`role.${r}` as MessageKey)}{' '}
          </label>
        ))}
      </fieldset>
      <Button type="submit" disabled={roles.length === 0}>
        {t('users.inviteSend')}
      </Button>
      {result === 'forbidden' ? <FormMessage tone="error">{t('users.inviteForbidden')}</FormMessage> : null}
      {result === 'invalid' ? <FormMessage tone="error">{t('users.inviteFailed')}</FormMessage> : null}
      {result && typeof result === 'object' ? (
        <div>
          <div className="ocs-board__meta">
            {t(result.emailed ? 'users.linkEmailed' : 'users.inviteLink')}
          </div>
          <div className="ocs-secret" data-testid="invite-link">
            {result.link}
          </div>
        </div>
      ) : null}
    </form>
  );
}

export function UserRoles() {
  const { t } = useI18n();
  const [users, setUsers] = useState<UserWithRoles[] | 'failed' | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    loadUsers().then(setUsers, () => {
      setUsers('failed');
    });
  }, [version]);
  return (
    <Card title={t('users.title')} titleId="admin-users">
      <p>{t('users.intro')}</p>
      <InviteForm
        onDone={() => {
          setVersion((v) => v + 1);
        }}
      />
      {users === 'failed' ? <FormMessage tone="error">{t('users.failed')}</FormMessage> : null}
      {Array.isArray(users) ? (
        <table className="ocs-table">
          <thead>
            <tr>
              <th scope="col">{t('users.person')}</th>
              <th scope="col">{t('users.roles')}</th>
              <th scope="col">{t('agents.col.do')}</th>
            </tr>
          </thead>
          <tbody>
            {users
              .filter((u) => u.kind === 'staff' && !u.archived)
              .map((u) => (
                <UserRow
                  key={`${u.id}-${u.roles.join()}`}
                  user={u}
                  onSaved={() => {
                    setVersion((v) => v + 1);
                  }}
                />
              ))}
          </tbody>
        </table>
      ) : null}
    </Card>
  );
}
