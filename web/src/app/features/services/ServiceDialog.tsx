import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { FileInput } from '@astryxdesign/core/FileInput';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList';
import { HStack } from '@astryxdesign/core/Stack';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useId, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { errorText } from '../../api/errors';
import { useApiMutation } from '../../lib/data';
import { useNotify } from '../../lib/notify';
import { FORGETS, saveService } from './api';
import {
  ICON_LIMIT,
  ID_PATTERN,
  NAME_LIMIT,
  RESERVED_IDS,
  ROLE_PATTERN,
  ROLES_LIMIT,
  VISIBILITY,
} from './labels';
import { ServiceIcon } from './ServiceIcon';
import type { SavedService, Service, ServiceRequest, Visibility } from './types';

type Field = 'id' | 'name' | 'icon' | 'roles' | 'clientId';
type Errors = Partial<Record<Field, string>>;

interface Props {
  /** The service to change; none adds a new one. */
  service?: Service;
  /** The registered services: a taken id is refused here, since saving it would change that service. */
  taken: readonly Service[];
  onSaved: (saved: SavedService) => void;
  onClose: () => void;
}

function readIcon(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('unreadable file'));
    reader.readAsDataURL(file);
  });
}

function rolesOf(text: string): string[] {
  return [...new Set(text.split(/[\s,]+/).filter(Boolean))];
}

function idError(id: string, taken: readonly Service[]): string | undefined {
  if (!ID_PATTERN.test(id)) return 'До 32 знаков: строчные латинские буквы, цифры и дефис';
  if (RESERVED_IDS.includes(id)) return 'Этот адрес занят самим сайтом';
  return taken.some((service) => service.id === id || service.path === `/${id}`)
    ? 'Такой сервис уже есть'
    : undefined;
}

function rolesError(roles: readonly string[]): string | undefined {
  if (roles.length === 0) return 'Нужна хотя бы одна роль';
  if (roles.length > ROLES_LIMIT) return `Не больше ${ROLES_LIMIT} ролей`;
  return roles.every((role) => ROLE_PATTERN.test(role))
    ? undefined
    : 'Строчные латинские буквы, цифры, дефис и подчёркивание; первой — буква';
}

/**
 * Adds a service or changes one. The address of a new service is its id, the way Caddy serves it
 * (Backend `docs/contracts/services.md`), so there is no field for the path.
 */
export function ServiceDialog({ service, taken, onSaved, onClose }: Props) {
  const formId = useId();
  const notify = useNotify();
  const [id, setId] = useState(service?.id ?? '');
  const [name, setName] = useState(service?.name ?? '');
  const [icon, setIcon] = useState(service?.icon ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [visibility, setVisibility] = useState<Visibility>(service?.visibility ?? 'closed');
  const [roles, setRoles] = useState(service ? service.roles.join(', ') : 'member, admin');
  const [clientId, setClientId] = useState(service?.clientId ?? '');
  const [errors, setErrors] = useState<Errors>({});

  const save = useApiMutation({
    run: (request: ServiceRequest) => saveService(id.trim(), request),
    forgets: FORGETS,
    done: service ? 'Сервис сохранён' : 'Сервис добавлен',
  });

  const status = (field: Field) => {
    const message = errors[field];
    return message ? ({ type: 'error', message } as const) : undefined;
  };
  const clear = (field: Field) => setErrors((current) => ({ ...current, [field]: undefined }));

  async function pickIcon(picked: File | null) {
    setFile(picked);
    clear('icon');
    if (!picked) {
      setIcon(service?.icon ?? '');
      return;
    }
    const uri = await readIcon(picked).catch(() => '');
    if (!uri.startsWith('data:image/')) {
      setErrors((current) => ({ ...current, icon: 'Нужна картинка: SVG, PNG или WebP' }));
    } else if (uri.length > ICON_LIMIT) {
      setErrors((current) => ({ ...current, icon: 'Картинка больше 6 КБ' }));
    } else setIcon(uri);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    const list = rolesOf(roles);
    const client = visibility === 'closed' ? clientId.trim() : '';
    const found: Errors = {
      id: service ? undefined : idError(id.trim(), taken),
      name: name.trim() ? undefined : 'Введите название',
      icon: errors.icon ?? (icon ? undefined : 'Выберите значок'),
      roles: rolesError(list),
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    save.mutate(
      {
        path: service?.path ?? `/${id.trim()}`,
        name: name.trim(),
        icon,
        visibility,
        roles: list,
        clientId: client || null,
      },
      {
        onSuccess: onSaved,
        onError: (error) => {
          const code = error instanceof ApiError ? error.code : '';
          // The other rules of an entry are checked above.
          if (code === 'invalid_request_data' && client) {
            setErrors({ clientId: 'Такого клиента нет' });
          } else if (code === 'business_rule_violation' && service) {
            setErrors({ roles: 'Если вы убрали роль, сначала заберите её у людей' });
          } else notify.error(errorText(error, 'Не удалось сохранить сервис'));
        },
      },
    );
  }

  function close() {
    if (!save.isPending) onClose();
  }

  return (
    <Dialog
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) close();
      }}
      purpose="form"
      width={520}
    >
      <Layout
        header={
          <DialogHeader
            title={service ? 'Изменить сервис' : 'Добавить сервис'}
            subtitle={service ? service.path : undefined}
            onOpenChange={close}
          />
        }
        content={
          <LayoutContent>
            <form id={formId} onSubmit={submit} noValidate>
              <FormLayout>
                {service ? null : (
                  <TextInput
                    label="Адрес"
                    description="Часть адреса после widgets.alllexey.dev/, она же имя сервиса в Caddy. Потом не изменить."
                    value={id}
                    onChange={(value) => {
                      setId(value);
                      clear('id');
                    }}
                    status={status('id')}
                    autoComplete="off"
                    hasSpellCheck={false}
                    hasAutoFocus
                  />
                )}
                <TextInput
                  label="Название"
                  value={name}
                  onChange={(value) => {
                    setName(value.slice(0, NAME_LIMIT));
                    clear('name');
                  }}
                  status={status('name')}
                  autoComplete="off"
                />
                <div className="services-icon-field">
                  <ServiceIcon src={icon} />
                  <FileInput
                    label="Значок"
                    accept="image/svg+xml,image/png,image/webp"
                    placeholder={
                      service ? 'Заменить картинку до 6 КБ' : 'SVG, PNG или WebP до 6 КБ'
                    }
                    value={file}
                    onChange={(picked) => void pickIcon(Array.isArray(picked) ? null : picked)}
                    status={status('icon')}
                    statusVariant="detached"
                  />
                </div>
                <RadioList
                  label="Кому открыт"
                  value={visibility}
                  onChange={(value) => setVisibility(value as Visibility)}
                >
                  <RadioListItem
                    value="closed"
                    label={VISIBILITY.closed.label}
                    description="Только людям с ролью; остальные видят обычную страницу 404"
                  />
                  <RadioListItem
                    value="public"
                    label={VISIBILITY.public.label}
                    description="Всем, даже без входа; роль даёт дополнительные права"
                  />
                </RadioList>
                <TextInput
                  label="Роли"
                  description="Через запятую. Что разрешает роль, решает сам сервис."
                  value={roles}
                  onChange={(value) => {
                    setRoles(value);
                    clear('roles');
                  }}
                  status={status('roles')}
                  autoComplete="off"
                  hasSpellCheck={false}
                />
                {visibility === 'closed' ? (
                  <TextInput
                    label="ID клиента"
                    description="Если сервис подключают к аккаунту: без роли его не подключить, а вместе с ролью подключение пропадёт."
                    value={clientId}
                    onChange={(value) => {
                      setClientId(value);
                      clear('clientId');
                    }}
                    status={status('clientId')}
                    isOptional
                    autoComplete="off"
                    hasSpellCheck={false}
                  />
                ) : null}
              </FormLayout>
            </form>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="Отмена" variant="ghost" onClick={close} isDisabled={save.isPending} />
              <Button
                label={service ? 'Сохранить' : 'Добавить'}
                variant="primary"
                type="submit"
                form={formId}
                isLoading={save.isPending}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
