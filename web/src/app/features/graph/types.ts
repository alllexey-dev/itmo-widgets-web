// The wire shapes of `GET /api/admin/friends/graph` (`docs/contracts/admin.md`, Friends graph, in
// itmo-widgets-backend). The route is newer than the OpenAPI snapshot in `src/app/api`, which is
// taken from Backend `master`; once a snapshot has it these become aliases of
// `AdminFriendsGraph`, `AdminGraphUser` and `AdminGraphLink` of the generated schema.

/** A registered user; `name` is empty when Backend has none. */
export interface GraphUser {
  isu: number;
  name: string;
  pictureUrl: string | null;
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
