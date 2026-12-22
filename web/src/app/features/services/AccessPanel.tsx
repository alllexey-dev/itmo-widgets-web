import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Link } from '@astryxdesign/core/Link';
import { List, ListItem } from '@astryxdesign/core/List';
import { Selector } from '@astryxdesign/core/Selector';
import { HStack } from '@astryxdesign/core/Stack';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Token } from '@astryxdesign/core/Token';
import { KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useApiMutation, useApiQuery } from '../../lib/data';
import { formatDate } from '../../lib/format';
import { Loadable } from '../../lib/Loadable';
import { Panel } from '../../lib/Panel';
import { accessPath, FORGETS, grantAccess, revokeAccess } from './api';
import { ISU_PATTERN, personName, roleLabel } from './labels';
import type { Access, Service } from './types';

function aboutOf(access: Access): string {
  const by = access.grantedBy?.name.trim();
  return [
    // The name of a person without an account is their number already.
    access.user?.name.trim() ? `ИСУ ${access.isu}` : 'ещё не заходил в ITMO.Widgets',
    `выдано ${formatDate(access.grantedAt)}${by ? ` (${by})` : ''}`,
  ].join(' · ');
}

function GrantForm({ service }: { service: Service }) {
  const [isu, setIsu] = useState('');
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState('');
  // The first role is the ordinary one; a role the service no longer has is not offered.
  const role = service.roles.includes(chosen) ? chosen : (service.roles[0] ?? '');
  const grant = useApiMutation({
    run: (target: number) => grantAccess(service.id, target, role),
    forgets: FORGETS,
    done: (access) => `${personName(access)}: ${roleLabel(access.role)}`,
    failed: 'Не удалось выдать доступ',
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (grant.isPending) return;
    const value = isu.trim();
    if (!ISU_PATTERN.test(value)) {
      setError('Номер ИСУ — шесть цифр');
      return;
    }
    grant.mutate(Number(value), { onSuccess: () => setIsu('') });
  }

  return (
    <form className="services-grant" onSubmit={submit} noValidate>
      <TextInput
        label="Номер ИСУ"
        value={isu}
        onChange={(value) => {
          setIsu(value);
          setError('');
        }}
        status={error ? { type: 'error', message: error } : undefined}
        inputMode="numeric"
        autoComplete="off"
      />
      <Selector
        label="Роль"
        value={role}
        onChange={setChosen}
        options={service.roles.map((value) => ({ value, label: roleLabel(value) }))}
      />
      <Button label="Выдать доступ" variant="primary" type="submit" isLoading={grant.isPending} />
    </form>
  );
}

/** What a revocation does, in full. */
function revokeText(service: Service, access: Access): string {
  const closes =
    service.visibility === 'closed'
      ? `сервис «${service.name}» закроется сразу`
      : `в сервисе «${service.name}» роли больше не будет`;
  const client = service.clientId ? ', и подключение аккаунта к сервису пропадёт' : '';
  return `${personName(access)}: ${closes}${client}.`;
}

/** Who holds a role in the service, with granting by ISU number and revoking. */
export function AccessPanel({ service }: { service: Service }) {
  const access = useApiQuery<Access[]>(accessPath(service.id));
  // The person stays in the dialog while it closes, so its text does not vanish.
  const [asked, setAsked] = useState<{ access: Access | null; isOpen: boolean }>({
    access: null,
    isOpen: false,
  });
  const revoke = useApiMutation({
    run: (isu: number) => revokeAccess(service.id, isu),
    forgets: FORGETS,
    done: (result) =>
      result.revokedConnections > 0 ? 'Доступ и подключение отозваны' : 'Доступ отозван',
    failed: 'Не удалось отозвать доступ',
  });

  async function apply() {
    if (asked.access) await revoke.mutateAsync(asked.access.isu).catch(() => undefined);
    setAsked((current) => ({ ...current, isOpen: false }));
  }

  return (
    <>
      <Panel
        title="Выдать доступ"
        hint="Можно заранее, до первого входа. Новая роль заменяет прежнюю."
        body="content"
      >
        <GrantForm service={service} />
      </Panel>
      <Panel title="У кого есть доступ">
        <Loadable
          resource={access}
          label="Загружаем доступ"
          errorTitle="Не удалось загрузить доступ"
          isCompact
        >
          {(list) =>
            list.length === 0 ? (
              <EmptyState
                icon={<KeyRound size={32} />}
                title="Ролей ни у кого нет"
                description={
                  service.visibility === 'closed'
                    ? 'Сейчас сервис не открывается никому'
                    : 'Сервис открыт всем, но без особых прав'
                }
                headingLevel={3}
                isCompact
              />
            ) : (
              <List aria-label="У кого есть доступ">
                {list.map((item) => (
                  <ListItem
                    key={item.isu}
                    startContent={
                      <Avatar
                        name={personName(item)}
                        src={item.user?.pictureUrl ?? undefined}
                        size={32}
                      />
                    }
                    label={
                      <HStack gap={2} vAlign="center" wrap="wrap">
                        {item.user ? (
                          <Link href={`/admin/users/${item.isu}`} weight="medium" color="primary">
                            {personName(item)}
                          </Link>
                        ) : (
                          <span>{personName(item)}</span>
                        )}
                        <Token size="sm" label={roleLabel(item.role)} />
                      </HStack>
                    }
                    // A node, not a string: a string is cut to one line, and on a phone this takes two.
                    description={<span>{aboutOf(item)}</span>}
                    endContent={
                      <Button
                        label="Отозвать"
                        aria-label={`Отозвать доступ: ${personName(item)}`}
                        variant="ghost"
                        size="sm"
                        onClick={() => setAsked({ access: item, isOpen: true })}
                      />
                    }
                  />
                ))}
              </List>
            )
          }
        </Loadable>
      </Panel>
      <AlertDialog
        isOpen={asked.isOpen}
        onOpenChange={(isOpen) => {
          if (!revoke.isPending) setAsked((current) => ({ ...current, isOpen }));
        }}
        title="Отозвать доступ?"
        description={asked.access ? revokeText(service, asked.access) : ''}
        actionLabel="Отозвать"
        actionVariant="destructive"
        isActionLoading={revoke.isPending}
        onAction={apply}
      />
    </>
  );
}
