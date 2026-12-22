import type { Access, Visibility } from './types';

export const ISU_PATTERN = /^\d{6}$/;
/** What Backend accepts as an id and as a role. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;
export const ROLE_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/;
export const RESERVED_IDS: readonly string[] = ['api', 'internal'];
export const NAME_LIMIT = 60;
export const ROLES_LIMIT = 10;
/** The whole `data:` URI, base64 included: a file of about 6 KB. */
export const ICON_LIMIT = 8192;

export const VISIBILITY: Record<Visibility, { label: string; color: 'green' | 'gray' }> = {
  public: { label: 'Открытый', color: 'green' },
  closed: { label: 'Закрытый', color: 'gray' },
};

/** The roles services usually have; a service may name its own, which is shown as it is. */
const ROLES: Record<string, string | undefined> = {
  member: 'Участник',
  admin: 'Администратор',
};

export function roleLabel(role: string): string {
  return ROLES[role] ?? role;
}

export function personName(access: Access): string {
  return access.user?.name.trim() || `ИСУ ${access.isu}`;
}
