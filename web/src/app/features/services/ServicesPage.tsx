import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Item } from '@astryxdesign/core/Item';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Token } from '@astryxdesign/core/Token';
import { Blocks, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { useApiQuery } from '../../lib/data';
import { counted } from '../../lib/format';
import { Loadable } from '../../lib/Loadable';
import { PageHeader } from '../../lib/PageHeader';
import { Panel } from '../../lib/Panel';
import { serviceHref, SERVICES_PATH } from './api';
import { VISIBILITY } from './labels';
import { SecretDialog } from './SecretDialog';
import { ServiceDialog } from './ServiceDialog';
import { ServiceIcon } from './ServiceIcon';
import type { Service } from './types';

function peopleText(service: Service): string {
  return service.people === 0
    ? 'ролей нет'
    : counted(service.people, ['человек с ролью', 'человека с ролью', 'человек с ролью']);
}

/** `/admin/services`: the web services of the site; each opens to who may use it. */
export default function ServicesPage() {
  const services = useApiQuery<Service[]>(SERVICES_PATH);
  const [isAdding, setIsAdding] = useState(false);
  const [secret, setSecret] = useState<{ name: string; value: string } | null>(null);

  const add = (variant: 'primary' | 'secondary') => (
    <Button
      label="Добавить сервис"
      icon={<Plus size={16} />}
      variant={variant}
      onClick={() => setIsAdding(true)}
    />
  );

  return (
    <VStack gap={6}>
      <PageHeader
        title="Сервисы"
        text="Что работает на сайте и у кого есть доступ"
        actions={add('primary')}
      />
      <Panel title="Все сервисы">
        <Loadable
          resource={services}
          label="Загружаем сервисы"
          errorTitle="Не удалось загрузить сервисы"
          isCompact
        >
          {(list) =>
            list.length === 0 ? (
              <EmptyState
                icon={<Blocks size={32} />}
                title="Сервисов пока нет"
                description="Добавьте первый: после этого он появится в меню сайта"
                headingLevel={3}
                isCompact
              />
            ) : (
              list.map((service) => (
                <Item
                  key={service.id}
                  href={serviceHref(service.id)}
                  startContent={<ServiceIcon src={service.icon} />}
                  label={service.name}
                  description={`${service.path} · ${peopleText(service)}`}
                  endContent={
                    <HStack gap={2} vAlign="center">
                      <Token
                        size="sm"
                        label={VISIBILITY[service.visibility].label}
                        color={VISIBILITY[service.visibility].color}
                      />
                      <ChevronRight size={16} aria-hidden />
                    </HStack>
                  }
                />
              ))
            )
          }
        </Loadable>
      </Panel>
      {isAdding ? (
        <ServiceDialog
          taken={services.data ?? []}
          onClose={() => setIsAdding(false)}
          onSaved={(saved) => {
            setIsAdding(false);
            if (saved.secret) setSecret({ name: saved.service.name, value: saved.secret });
          }}
        />
      ) : null}
      {secret ? (
        <SecretDialog name={secret.name} secret={secret.value} onClose={() => setSecret(null)} />
      ) : null}
    </VStack>
  );
}
