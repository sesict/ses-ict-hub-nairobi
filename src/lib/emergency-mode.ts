// Temporary incident release (Supabase REST quota exhausted). Disable after
// live catalog and checkout recover. Only a production build enables it;
// direct Node tests and dev retain their normal behavior.
export const EMERGENCY_CATALOG_SNAPSHOT_DATE = '22 December 2026';
export const EMERGENCY_CATALOG_ENABLED = true;
export function isEmergencyCatalogMode(): boolean {
  return EMERGENCY_CATALOG_ENABLED && import.meta.env?.PROD === true;
}
