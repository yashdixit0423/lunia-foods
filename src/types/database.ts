// Placeholder until `npm run db:types` can generate this from the Supabase
// project (needs .env). Shape matches `supabase gen types typescript` output.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: {
      is_admin: { Args: Record<string, never>; Returns: boolean };
    };
    Enums: {
      app_role: 'admin' | 'staff';
    };
    CompositeTypes: Record<string, never>;
  };
}
