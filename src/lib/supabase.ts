import { createClient, type SupabaseClient } from '@supabase/supabase-js';
// Public anon key only. Never put a service_role key in a mobile app: RLS in supabase/migrations protects the data.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
export const isSupabaseConfigured = !!supabase;
