// D-60 (Vlad, 5 Dec 2026): the store installation plan catalogue — everything a PM can plan for a store. Codes are
// stable (stored in plans, later in stock, D-59); labels come from i18n `catalogue.<code>`. `model` is the priced and
// time-standard model a sensor or edge device counts as in a quotation (D-40, D-42); accessories have none and are not
// quoted. Adding an item is a config change with a decision line, not a migration.
export type CatalogueKind = 'sensor' | 'edge' | 'accessory';
export interface CatalogueItem {
  readonly code: string;
  readonly kind: CatalogueKind;
  readonly model?: string;
}

export const catalogue = [
  { code: 'G6-W', kind: 'sensor', model: 'G6' },
  { code: 'G6-B', kind: 'sensor', model: 'G6' },
  { code: 'G6S-W', kind: 'sensor', model: 'G6S' },
  { code: 'G6S-B', kind: 'sensor', model: 'G6S' },
  { code: 'G6H-W', kind: 'sensor', model: 'G6H' },
  { code: 'G6H-B', kind: 'sensor', model: 'G6H' },
  { code: 'G6WIFI-W', kind: 'sensor', model: 'G6 WiFi' },
  { code: 'G6WIFI-B', kind: 'sensor', model: 'G6 WiFi' },
  { code: 'G6SWIFI-W', kind: 'sensor', model: 'G6S WiFi' },
  { code: 'G6SWIFI-B', kind: 'sensor', model: 'G6S WiFi' },
  { code: 'CBOX', kind: 'edge', model: 'CBox' },
  { code: 'POLE-20-40', kind: 'accessory' },
  { code: 'POLE-40-80', kind: 'accessory' },
  { code: 'MOUNT-POLE', kind: 'accessory' },
  { code: 'BRACKET-W', kind: 'accessory' },
  { code: 'BRACKET-B', kind: 'accessory' },
  { code: 'MOUNT-BRACKET-W', kind: 'accessory' },
  { code: 'MOUNT-BRACKET-B', kind: 'accessory' },
] as const satisfies readonly CatalogueItem[];

export type CatalogueCode = (typeof catalogue)[number]['code'];
export const CATALOGUE_CODES = catalogue.map((c) => c.code) as [CatalogueCode, ...CatalogueCode[]];
export const catalogueItem = (code: string): CatalogueItem | undefined =>
  catalogue.find((c) => c.code === code);
