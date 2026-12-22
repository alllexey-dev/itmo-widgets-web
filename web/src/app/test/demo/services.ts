import type { Access } from '../../features/services/types';
import { minutesAgo } from '../admin';
import { accessOf, ICON, ICON_SQUARE, serviceOf, servicesBackend } from '../services';
import { audited, SERVICE_GRANTS } from './admin';
import { AUTHORS, STAFF, STUDENTS, type DemoPerson } from './people';

/** Demo answers of Сервисы; invented services and people only. */

const summary = ({ isu, name, group }: DemoPerson) => ({
  isu,
  name,
  pictureUrl: null,
  groups: [group],
});

/** The people of the demo a role can be granted to by name; any other number stays a number. */
const people = [...Object.values(STAFF), ...Object.values(STUDENTS), ...AUTHORS].map(summary);

const access: Access[] = [
  ...SERVICE_GRANTS.map(({ who, role, daysAgo }) =>
    accessOf(who.isu, {
      role,
      user: summary(who),
      grantedBy: summary(STAFF.anna),
      grantedAt: minutesAgo(daysAgo * 24 * 60),
    }),
  ),
  // Granted in advance: nobody has signed in with this number yet.
  accessOf(498765, { grantedBy: summary(STAFF.anna), grantedAt: minutesAgo(90) }),
].sort((a, b) => a.isu - b.isu);

export const { handlers } = servicesBackend({
  services: [
    serviceOf({
      id: 'demo-lab',
      path: '/demo-lab',
      name: 'Лаборатория',
      icon: ICON,
      clientId: 'demo-lab',
    }),
    serviceOf({
      id: 'map',
      path: '/map',
      name: 'Карта',
      icon: ICON_SQUARE,
      visibility: 'public',
      roles: ['editor'],
    }),
  ],
  access: { 'demo-lab': access },
  people,
  connections: { [STAFF.gleb.isu]: 1 },
  audited,
});
