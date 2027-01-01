// In-memory stand-in for the service client, for handler tests: no network, no real account touched.
export interface FakeState {
  callerId: string;
  platformAdmins?: string[];
  mayEdit?: boolean;
  /** user id -> company the profile currently works in */
  profiles: Record<string, string | null>;
  /** user id -> number of extra company attachments */
  memberships?: Record<string, number>;
  membershipError?: boolean;
  emails?: Record<string, string>;
}

export interface FakeAdmin {
  // deno-lint-ignore no-explicit-any
  client: any;
  authUpdates: { userId: string; attrs: Record<string, unknown> }[];
  profileUpdates: { userId: string; values: Record<string, unknown> }[];
}

export function fakeAdmin(state: FakeState): FakeAdmin {
  const authUpdates: FakeAdmin["authUpdates"] = [];
  const profileUpdates: FakeAdmin["profileUpdates"] = [];

  const from = (table: string) => {
    let userId = "";
    let update: Record<string, unknown> | null = null;
    const read = () => {
      if (table === "platform_admins") return { data: state.platformAdmins?.includes(userId) ? { id: "pa" } : null, error: null };
      if (table === "profiles") return { data: userId in state.profiles ? { tenant_id: state.profiles[userId] } : null, error: null };
      throw new Error(`unexpected read on ${table}`);
    };
    const builder = {
      select: () => builder,
      update: (values: Record<string, unknown>) => { update = values; return builder; },
      eq: (_column: string, value: string) => { userId = value; return builder; },
      maybeSingle: () => Promise.resolve(read()),
      // Awaiting the builder itself: a head count, or the end of an update.
      then: (resolve: (v: unknown) => unknown) => {
        if (update) { profileUpdates.push({ userId, values: update }); return resolve({ error: null }); }
        if (table !== "user_tenant_memberships") throw new Error(`unexpected count on ${table}`);
        return resolve(state.membershipError
          ? { count: null, error: { message: "boom" } }
          : { count: state.memberships?.[userId] ?? 0, error: null });
      },
    };
    return builder;
  };

  const client = {
    from,
    rpc: (name: string) => {
      if (name !== "has_permission") throw new Error(`unexpected rpc ${name}`);
      return Promise.resolve({ data: state.mayEdit ?? true, error: null });
    },
    auth: {
      getUser: () => Promise.resolve({ data: { user: { id: state.callerId } }, error: null }),
      admin: {
        getUserById: (id: string) => Promise.resolve({ data: { user: { id, email: state.emails?.[id] ?? "" } }, error: null }),
        updateUserById: (userId: string, attrs: Record<string, unknown>) => {
          authUpdates.push({ userId, attrs });
          return Promise.resolve({ data: {}, error: null });
        },
      },
    },
  };
  return { client, authUpdates, profileUpdates };
}

export const post = (body: unknown) =>
  new Request("http://local/fn", {
    method: "POST",
    headers: { Authorization: "Bearer test-token", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
