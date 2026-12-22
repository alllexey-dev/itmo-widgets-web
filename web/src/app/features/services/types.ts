import type { components } from '../../api/schema';

/**
 * The wire shapes of `/api/admin/services/**` (Backend `docs/contracts/admin.md`, Web services). They
 * are written here by hand because the OpenAPI snapshot follows Backend `master`: once it has these
 * routes, they become aliases of `components['schemas']` like in every other feature.
 */
type Person = components['schemas']['AdminUserSummary'];

export type Visibility = 'public' | 'closed';

export interface Service {
  id: string;
  path: string;
  name: string;
  /** A `data:image/` URI. */
  icon: string;
  visibility: Visibility;
  roles: string[];
  /** The client app whose pairing the role decides; closed services only. */
  clientId: string | null;
  /** How many people hold a role. */
  people: number;
}

export type ServiceRequest = Omit<Service, 'id' | 'people'>;

export interface SavedService {
  service: Service;
  /** The secret of a new service, shown this once; null on a change. */
  secret: string | null;
}

export interface Access {
  isu: number;
  role: string;
  /** Null until somebody with this number uses ITMO.Widgets. */
  user: Person | null;
  grantedBy: Person | null;
  grantedAt: string;
}

export interface Revocation {
  /** The person's connections of the service's client that ended with the role. */
  revokedConnections: number;
}
