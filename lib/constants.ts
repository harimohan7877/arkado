// Physical names stay compatible with the external importer until cutover.
// The obsolete catalog blob is deliberately absent from the read mapping.
export const SETTINGS_COLUMNS = {
  storefrontSettings: "gemini_key",
  categoryTree: "claude_key",
  collectionsAndOrders: "openai_key",
} as const;

export const SUPABASE_COLUMN_MAP: Readonly<Record<string, string>> = {
  settings: SETTINGS_COLUMNS.storefrontSettings,
  categories: SETTINGS_COLUMNS.categoryTree,
  featured_exams: SETTINGS_COLUMNS.collectionsAndOrders,
  orders: SETTINGS_COLUMNS.collectionsAndOrders,
};
