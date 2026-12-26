// R43 (D-37 decision 5, market-input-in-ocs.md §3): the questions behind a decision already taken. When one of them
// changes after the form was accepted, that decision is checked again. Keys of the Market Input template (v1, v2) and
// of the Site Information Cards (SOP-DEL-04 §4: a new opening date, a network change, an extra entrance); every
// readiness item of the checklist (D−20, D−2) belongs to `readiness`, whatever its key. The code reads only this list.
export const recheckTopics = {
  /** The planned installation date. */
  date: [
    'expected_date',
    'opening_date',
    'install_window',
    'install_allowed',
    'night_window',
    'mall_lead_days',
  ],
  /** What the installer was told: who opens, when, how to get in. */
  visit: [
    'opening_hours',
    'access_requirements',
    'access_contact_name',
    'access_contact_phone',
    'onsite_contact_name',
    'onsite_contact_phone',
    'landlord_contact',
    'ceiling_constraints',
    'ceiling_height_m',
    'entrance_count',
    'entrance_widths',
    'entrances',
    'access_approval',
    'contractor_documents',
    'visit_notice',
  ],
  /** Network, ports and power the installation relies on. */
  network: [
    'static_ip',
    'network_contact_name',
    'network_contact_email',
    'network_contact_phone',
    'poe_available',
    'poe_switch_model',
    'poe_switch_provider',
    'power_solution',
    'bandwidth_mbps',
    'bandwidth_confirmed',
    'free_ports',
    'required_ports',
    'cable_category',
    'additional_switch',
    'it_contact',
    'network_type',
    'ip_assignment',
    'firewall_on_site',
    'power_outlets',
    'network_owner',
    'switch_access',
    'addressing',
    'poe_racks',
    'firewall',
  ],
} as const;
