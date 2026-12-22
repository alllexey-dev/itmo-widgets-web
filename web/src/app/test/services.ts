import { http, type RequestHandler } from 'msw';
import type { Access, SavedService, Service, ServiceRequest } from '../features/services/types';
import type { AdminUserItem } from '../features/users/types';
import type { Audited } from './admin';
import { fail, ok, server } from './server';

const svg = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`,
  )}`;

export const ICON = svg('<circle cx="12" cy="12" r="9" fill="#5b8def"/>');
export const ICON_SQUARE = svg('<rect x="4" y="4" width="16" height="16" rx="4" fill="#e0915c"/>');

export function serviceOf(overrides: Partial<Service> = {}): Service {
  return {
    id: 'synthetic-service',
    path: '/synthetic-service',
    name: 'Закрытый сервис',
    icon: ICON,
    visibility: 'closed',
    roles: ['member', 'admin'],
    clientId: null,
    people: 0,
    ...overrides,
  };
}

export function accessOf(isu: number, overrides: Partial<Access> = {}): Access {
  return {
    isu,
    role: 'member',
    user: null,
    grantedBy: null,
    grantedAt: '2026-12-01T09:00:00Z',
    ...overrides,
  };
}

interface Options {
  services: Service[];
  /** Who holds a role, by the id of the service. */
  access?: Record<string, Access[]>;
  /** The accounts Backend knows: a role of any other number has no name. */
  people?: readonly Pick<AdminUserItem, 'isu' | 'name' | 'pictureUrl' | 'groups'>[];
  /** Live connections of the services' clients, by ISU: they end with the role. */
  connections?: Record<number, number>;
  audited?: Audited;
}

/** `/api/admin/services/**` with Backend's rules, and what it was asked to change. */
export function servicesBackend({
  services: initial,
  access: initialAccess = {},
  people = [],
  connections = {},
  audited = () => undefined,
}: Options) {
  let services = [...initial];
  const access = new Map(Object.entries(initialAccess).map(([id, list]) => [id, [...list]]));
  const calls: string[] = [];
  let secrets = 0;

  const secret = () => {
    secrets += 1;
    return `iwsvc_${'synthetic'.repeat(4)}${String(secrets).padStart(7, '0')}`;
  };
  const peopleOf = (id: string) => access.get(id) ?? [];
  const known = (id: unknown) => services.some((service) => service.id === id);
  const listed = () =>
    services
      .map((service) => ({ ...service, people: peopleOf(service.id).length }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  const handlers: RequestHandler[] = [
    http.get('*/api/admin/services', () => ok(listed())),
    http.put('*/api/admin/services/:id', async ({ params, request }) => {
      const id = String(params.id);
      const body = (await request.json()) as ServiceRequest;
      calls.push(`save ${id} ${JSON.stringify({ ...body, icon: body.icon.slice(0, 11) })}`);
      if (body.clientId?.startsWith('unknown')) return fail(400, 'invalid_request_data');
      if (peopleOf(id).some((item) => !body.roles.includes(item.role))) {
        return fail(409, 'business_rule_violation');
      }
      const isNew = !known(id);
      const service: Service = { ...body, id, people: peopleOf(id).length };
      services = [...services.filter((item) => item.id !== id), service];
      audited(
        'SERVICE_CHANGED',
        `service:${id}`,
        [
          isNew ? 'created' : 'updated',
          body.visibility,
          `path ${body.path}`,
          `roles ${body.roles.join(' ')}`,
          ...(body.clientId ? [`client ${body.clientId}`] : []),
        ].join(', '),
      );
      return ok({ service, secret: isNew ? secret() : null } satisfies SavedService);
    }),
    http.post('*/api/admin/services/:id/secret', ({ params }) => {
      if (!known(params.id)) return fail(404, 'not_found');
      calls.push(`secret ${String(params.id)}`);
      audited('SERVICE_SECRET_REPLACED', `service:${String(params.id)}`, null);
      return ok({ secret: secret() });
    }),
    http.get('*/api/admin/services/:id/access', ({ params }) =>
      known(params.id) ? ok(peopleOf(String(params.id))) : fail(404, 'not_found'),
    ),
    http.put('*/api/admin/services/:id/access/:isu', async ({ params, request }) => {
      const id = String(params.id);
      const isu = Number(params.isu);
      const { role } = (await request.json()) as { role: string };
      calls.push(`grant ${id} ${isu} ${role}`);
      if (!known(id)) return fail(404, 'not_found');
      const person = people.find((item) => item.isu === isu);
      const previous = peopleOf(id).find((item) => item.isu === isu);
      const granted = accessOf(isu, {
        role,
        grantedAt: new Date().toISOString(),
        user: person
          ? { isu, name: person.name, pictureUrl: person.pictureUrl, groups: person.groups }
          : null,
      });
      access.set(
        id,
        [...peopleOf(id).filter((item) => item.isu !== isu), granted].sort((a, b) => a.isu - b.isu),
      );
      if (previous?.role !== role) {
        const change = previous ? `${previous.role} -> ${role}` : role;
        audited('SERVICE_ACCESS_GRANTED', `user:${isu}`, `service ${id}, role ${change}`);
      }
      return ok(granted);
    }),
    http.delete('*/api/admin/services/:id/access/:isu', ({ params }) => {
      const id = String(params.id);
      const isu = Number(params.isu);
      calls.push(`revoke ${id} ${isu}`);
      const held = peopleOf(id).find((item) => item.isu === isu);
      const ended = held && services.find((item) => item.id === id)?.clientId;
      const revokedConnections = ended ? (connections[isu] ?? 0) : 0;
      access.set(
        id,
        peopleOf(id).filter((item) => item.isu !== isu),
      );
      if (held) {
        const tail = revokedConnections > 0 ? `, ${revokedConnections} connections revoked` : '';
        audited('SERVICE_ACCESS_REVOKED', `user:${isu}`, `service ${id}, role ${held.role}${tail}`);
      }
      return ok({ revokedConnections });
    }),
  ];
  return { handlers, calls };
}

export function mockServices(options: Options) {
  const backend = servicesBackend(options);
  server.use(...backend.handlers);
  return backend;
}
