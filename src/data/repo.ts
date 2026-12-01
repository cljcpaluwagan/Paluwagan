import { createSupabaseRepo } from './supabaseRepo';
import { createDemoRepo } from './demoRepo';
import { supabase } from '../lib/supabase';
import type { Repo } from '../types';
export const repo: Repo = supabase ? createSupabaseRepo(supabase) : createDemoRepo();
