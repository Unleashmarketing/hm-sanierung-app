/* Gemeinsame Typen für Angebote und Einstellungen (Spiegel von public/config.js). */

export const FIXED_CATEGORIES = [
  { id: "entr", label: "Entrümpelung" },
  { id: "maler", label: "Malerarbeiten" },
  { id: "boden", label: "Bodensanierung" },
  { id: "trocken", label: "Trockenbau" },
  { id: "abriss", label: "Abriss / Rückbau" },
];

export type Category = { id: string; label: string };
export type Settings = {
  prices: Record<string, number>;
  company: Record<string, unknown>;
  categories: Category[];
};
export type Position = {
  desc: string; detail: string; qty: number; unit: string; ep: number; amt: number; categoryId: string;
};
export type Draft = Record<string, unknown> & {
  offerId?: string; type?: string; done?: boolean; event?: string; location?: string;
  recipient?: string; savedAt?: string; totalBrutto?: number; positions?: Position[];
  fields?: Record<string, unknown>;
};

export function allCategories(s: Settings): Category[] {
  return [...FIXED_CATEGORIES, ...(s.categories || [])];
}
