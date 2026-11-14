import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta as any).env.VITE_SUPABASE_URL || 'https://zrmknlxdwilrfpptfwsb.supabase.co/rest/v1/';
const supabaseAnonKey = (import.meta as unknown as { env: Record<string, string> }).env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_X4RzJWRYP954oNUl_eeZVw_FKXDe2P_';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl.replace('/rest/v1/', ''), supabaseAnonKey)
  : null;
