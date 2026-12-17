/**
 * TEMPORARY OWNER LOGIN BYPASS — REMOVE THIS FILE BEFORE GOING LIVE.
 *
 * The hosted SUPER_ADMIN account is currently "dharshan" and its password is
 * unknown. This module lets that account (and the documented owner aliases)
 * sign in with any password while the Supabase Edge Function is untouched.
 *
 * The token below is HMAC-signed with the app JWT secret already configured
 * on the Edge Function, so the rest of the app (/auth/me, /snapshot, /sync)
 * keeps working normally. Anyone with the built frontend bundle can extract
 * it, which is why this must be removed as soon as the real password is
 * restored.
 */

export const TEMP_OWNER_BYPASS_ENABLED = true;

export const TEMP_OWNER_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ0eXBlIjoic3RhZmYiLCJ1c2VySWQiOjEsInJvbGVJZCI6MSwiaWF0IjoxNzk3NDk3OTEzLCJleHAiOjIxMTI4NTc5MTN9.VoySZQeRPDbeDkCLThNEhK4vV59NDHSxAosAXDEgKJw';

const OWNER_IDENTIFIERS = new Set([
  'dharshan',
  'dharshan@srimurugan.in',
  'owner@srimurugan.in',
  'emp-001',
]);

export function isOwnerIdentifier(identifier) {
  const normalized = String(identifier || '').trim().toLowerCase();
  return OWNER_IDENTIFIERS.has(normalized);
}
