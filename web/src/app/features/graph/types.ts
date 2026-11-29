// The wire shapes of `GET /api/admin/friends/graph` (`docs/contracts/admin.md`, Friends graph, in
// itmo-widgets-backend). The route is newer than the OpenAPI snapshot in `src/app/api`, which is
// taken from Backend `master`; once a snapshot has it these become aliases of
// `AdminFriendsGraph`, `AdminGraphUser` and `AdminGraphLink` of the generated schema.

/** A group of a user: `GroupData` of the admin contract. `course` is 0 when ITMO names none. */
export interface GraphGroup {
  name: string;
  course: number;
  facultyShortName: string;
}

/** A registered user; `name` is empty when Backend has none. */
export interface GraphUser {
  isu: number;
  name: string;
  pictureUrl: string | null;
  /**
   * The user's latest group, null for a user without one. Backend does not send this field yet:
   * it is what the page asks of the route. While no user carries a group the page has no
   * colouring and looks as it did before.
   */
  group?: GraphGroup | null;
}

/** Two users by ISU. For a pending request `from` asked `to`; for a friendship the order means nothing. */
export interface GraphLink {
  from: number;
  to: number;
}

export interface FriendsGraph {
  users: GraphUser[];
  friendships: GraphLink[];
  requests: GraphLink[];
}
