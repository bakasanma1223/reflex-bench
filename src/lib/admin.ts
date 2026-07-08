// User IDs allowed to view the admin dashboard.
//
// NOTE: This list is a UI convenience only — it controls whether the
// /admin/feedback route renders. The real access control lives in the
// database: the `feedback` and `events` tables have RLS policies that
// only allow SELECT for users listed in the `admin_users` table
// (checked via the `public.is_admin(uuid)` SECURITY DEFINER function).
//
// To grant admin access, insert the user's auth.uid() into the
// `admin_users` table (service role only) AND add the same UUID here so
// the admin page renders for them client-side.
export const ADMIN_USER_IDS: string[] = [
  // "PASTE-YOUR-UUID-HERE",
];

export function isAdminUserId(userId: string | null | undefined): boolean {
  if (!userId) return false;
  return ADMIN_USER_IDS.includes(userId);
}
