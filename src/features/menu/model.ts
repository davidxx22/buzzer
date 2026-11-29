import { isItemLabel, isUnitPriceMinor, menuLineLimits } from "../queue/ticket-rules.mjs";

export type MenuSize = { id: string; name: string; priceMinor: number };
export type MenuProduct = {
  id: string;
  revision: number;
  name: string;
  sizes: MenuSize[];
  image?: Blob;
};

export const menuLimits = { name: 48, sizeName: menuLineLimits.sizeName, sizes: 6, imageBytes: 2 * 1024 * 1024 };
export const menuImageTypes = ["image/jpeg", "image/png", "image/webp"];

const pesos = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

export function formatPrice(minor: number) {
  return pesos.format(minor / 100);
}

export function parsePrice(value: string) {
  const match = /^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const minor = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return isUnitPriceMinor(minor) ? minor : null;
}

export function makeMenuId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function validateMenuProduct(name: string, sizes: MenuSize[]): string {
  if (!isItemLabel(name, menuLimits.name)) return "Enter a product name.";
  if (!sizes.length || sizes.length > menuLimits.sizes ||
    sizes.some((size) => !isItemLabel(size.name, menuLimits.sizeName) || !isUnitPriceMinor(size.priceMinor))) {
    return "Enter a size and a valid price for every row.";
  }
  if (new Set(sizes.map(({ name }) => name.trim().toLowerCase())).size !== sizes.length) {
    return "Use a different name for each size.";
  }
  return "";
}
