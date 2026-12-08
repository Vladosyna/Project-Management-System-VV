// Admin: users and their roles (Vlad, 8 Dec). An admin ticks the staff roles of a person and saves; a removed role
// is revoked, never deleted, and the change is in the audit. The last admin cannot lose the role.
import { useEffect, useState } from 'react';
import { staffRoles } from '@ocs/contracts';
import { Button, Card, FormMessage, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { loadUsers, resetUserAccess, saveUserRoles, type UserWithRoles } from '../api.ts';

function UserRow(props: { user: UserWithRoles; onSaved: () => void }) {
  const { t } = useI18n();
  const [roles, setRoles] = useState<string[]>(props.user.roles);
  const [error, setError] = useState(false);
  const [reset, setReset] = useState<{ link: string } | 'failed' | null>(null);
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
              setReset(r ? { link: r.link } : 'failed');
            });
          }}
        >
          {t('users.reset')}
        </Button>
        {reset === 'failed' ? <FormMessage tone="error">{t('users.resetFailed')}</FormMessage> : null}
        {reset && reset !== 'failed' ? (
          <div>
            <div className="ocs-board__meta">{t('users.resetLink')}</div>
            <div className="ocs-secret" data-testid="reset-link">
              {reset.link}
            </div>
          </div>
        ) : null}
      </td>
    </tr>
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
