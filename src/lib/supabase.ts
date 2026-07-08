// Placeholder Supabase client (superseded by `@/integrations/supabase/client`).

export const supabase = {
  auth: {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    getUser: async () => ({ data: { user: null }, error: null }),
    signOut: async () => ({ error: null }),
  },
} as const;
