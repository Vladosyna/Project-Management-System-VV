// E12 AC2 — the answers of a store's Market Input an installer needs to do the work, in the order of the page. Contacts
// are personal data and are left out on purpose: a person passes them on (CLAUDE.md §3 rules 4 and 7).
export const installerFactKeys = [
  'street',
  'zip',
  'store_type',
  'store_size',
  'ceiling_height_m',
  'ceiling_constraints',
  'cable_category',
  'poe_available',
  'poe_switch_model',
  'free_ports',
  'required_ports',
  'opening_hours',
  'install_window',
  'install_allowed',
  'night_window',
  'access_requirements',
  'in_mall',
  'mall_lead_days',
] as const;
