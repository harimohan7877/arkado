import { createClient } from '@supabase/supabase-js';

// Supabase credentials loaded securely from environment variables
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables! Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local');
}

const isServer = typeof window === 'undefined';
const supabaseServiceKey = isServer ? process.env.SUPABASE_SERVICE_ROLE_KEY : undefined;

// SECURITY (Phase 4): fail fast when the service role key is missing on the
// server. The old code silently fell back to the anon key, which meant admin
// operations ran under RLS-restricted privileges without anyone noticing.
// If this throws in production, set SUPABASE_SERVICE_ROLE_KEY in Vercel.
if (isServer && !supabaseServiceKey) {
  throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY! Refusing to start the server-side admin client with the anon key. Set SUPABASE_SERVICE_ROLE_KEY in your environment.');
}

// Client-side (browser) — uses anon key
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Server-side (API routes) — uses service role key (guarded to never leak into client bundle)
export const supabaseAdmin = isServer
  ? createClient(supabaseUrl, supabaseServiceKey as string)
  : (null as unknown as ReturnType<typeof createClient>);

/**
 * Checks if a string is a valid UUID format.
 * Prevents PostgreSQL "invalid input syntax for type uuid" errors when querying tables with UUID primary keys.
 */
export function isUUID(str?: string | null): boolean {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
}

/**
 * Safely constructs a Supabase .or() filter string for marketplace_orders.
 * If the ID is a valid UUID, queries both `id` and `razorpay_order_id`.
 * If it is an order ID string (e.g. 'ARK-2026-4816'), queries only TEXT columns (`razorpay_order_id` and `razorpay_payment_id`).
 * NOTE: the column names are legacy (Razorpay was removed Nov 2026) —
 * `razorpay_order_id` now holds the PhonePe merchant order id and
 * `razorpay_payment_id` the PhonePe transaction id. Rename is a
 * post-launch cleanup; the code treats them as generic gateway ids.
 */
export function buildOrderQueryFilter(id: string): string {
  if (isUUID(id)) {
    return `id.eq.${id},razorpay_order_id.eq.${id}`;
  }
  return `razorpay_order_id.eq.${id},razorpay_payment_id.eq.${id}`;
}
