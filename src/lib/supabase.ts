// Client Supabase — projet nuvex-astral-connect (séparé de nuvex-print, même organisation Nuvex Technologie).
import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

export const SUPABASE_URL = 'https://kgpyjvhhroeslehldwrf.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_a6MpadIKJ8JDgVJnhMxe6w_04OTpmOq';

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});
