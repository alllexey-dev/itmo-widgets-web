import { api } from '../../api/client';
import type { Access, Revocation, SavedService, ServiceRequest } from './types';

export const SERVICES_PATH = '/api/admin/services';

/** The list counts people, the log records every change. */
export const FORGETS = [SERVICES_PATH, '/api/admin/audit'];

const servicePath = (id: string) => `${SERVICES_PATH}/${encodeURIComponent(id)}`;

export const accessPath = (id: string) => `${servicePath(id)}/access`;

export const serviceHref = (id: string) => `/admin/services/${id}`;

export const saveService = (id: string, request: ServiceRequest) =>
  api.put<SavedService>(servicePath(id), request);

export const newSecret = (id: string) => api.post<{ secret: string }>(`${servicePath(id)}/secret`);

export const grantAccess = (id: string, isu: number, role: string) =>
  api.put<Access>(`${accessPath(id)}/${isu}`, { role });

export const revokeAccess = (id: string, isu: number) =>
  api.delete<Revocation>(`${accessPath(id)}/${isu}`);
