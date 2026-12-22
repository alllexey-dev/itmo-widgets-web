import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Token } from '@astryxdesign/core/Token';
import { ExternalLink, KeyRound, SearchX, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { useApiMutation, useApiQuery } from '../../lib/data';
import { Loadable } from '../../lib/Loadable';
import { PageHeader } from '../../lib/PageHeader';
import { siteUrl } from '../../lib/router';
import { AccessPanel } from './AccessPanel';
import { newSecret, SERVICES_PATH } from './api';
import { VISIBILITY } from './labels';
import { SecretDialog } from './SecretDialog';
import { ServiceDialog } from './ServiceDialog';
import type { Service } from './types';

function Actions({ service, services }: { service: Service; services: readonly Service[] }) {
  const [open, setOpen] = useState<'form' | 'question' | null>(null);
  const [secret, setSecret] = useState('');
  const replace = useApiMutation({
    run: () => newSecret(service.id),
    forgets: ['/api/admin/audit'],
    failed: 'Не удалось создать секрет',
  });

  async function apply() {
    const answer = await replace.mutateAsync(undefined).catch(() => null);
    setOpen(null);
    if (answer) setSecret(answer.secret);
  }

  return (
    <HStack gap={2} wrap="wrap">
      <Button
        label="Открыть"
        icon={<ExternalLink size={16} />}
        href={siteUrl(`${service.path}/`)}
        variant="secondary"
      />
      <Button
        label="Новый секрет"
        icon={<KeyRound size={16} />}
        variant="secondary"
        onClick={() => setOpen('question')}
      />
      <Button
        label="Изменить"
        icon={<Settings2 size={16} />}
        variant="secondary"
        onClick={() => setOpen('form')}
      />
      {open === 'form' ? (
        <ServiceDialog
          service={service}
          taken={services}
          onClose={() => setOpen(null)}
          onSaved={() => setOpen(null)}
        />
      ) : null}
      <AlertDialog
        isOpen={open === 'question'}
        onOpenChange={(isOpen) => {
          if (!isOpen && !replace.isPending) setOpen(null);
        }}
        title="Создать новый секрет?"
        description="Прежний сразу перестанет подходить для списка доступа. Новый нужно будет вписать в Caddy и в настройки сервиса."
        actionLabel="Создать"
        actionVariant="destructive"
        isActionLoading={replace.isPending}
        onAction={apply}
      />
      {secret ? (
        <SecretDialog name={service.name} secret={secret} onClose={() => setSecret('')} />
      ) : null}
    </HStack>
  );
}

/** `/admin/services/:service`: one service, who holds a role in it and its settings. */
export default function ServicePage() {
  const { service: id } = useParams();
  const services = useApiQuery<Service[]>(SERVICES_PATH);
  const service = services.data?.find((item) => item.id === id);

  return (
    <VStack gap={6}>
      <PageHeader
        back={{ href: '/admin/services', label: 'Сервисы' }}
        title={service?.name ?? 'Сервис'}
        titleEnd={
          service ? (
            <Token
              label={VISIBILITY[service.visibility].label}
              color={VISIBILITY[service.visibility].color}
            />
          ) : undefined
        }
        text={service?.path}
        actions={service ? <Actions service={service} services={services.data ?? []} /> : undefined}
      />
      <Loadable
        resource={services}
        label="Загружаем сервис"
        errorTitle="Не удалось загрузить сервис"
      >
        {() =>
          service ? (
            <VStack gap={6}>
              <AccessPanel service={service} />
            </VStack>
          ) : (
            <Card padding={0}>
              <EmptyState
                icon={<SearchX size={32} />}
                title="Сервис не найден"
                description="Проверьте адрес или вернитесь к списку"
                actions={<Button label="К списку" href="/admin/services" variant="secondary" />}
              />
            </Card>
          )
        }
      </Loadable>
    </VStack>
  );
}
