// @ts-check

export const ticketStatuses = /** @type {const} */ (["waiting", "ready", "collected"]);
export const qrConfirmationTtl = 5 * 60;
export const orderLimits = { items: 8, name: 60, quantity: 99, notes: 240 };
export const menuLineLimits = { sizeName: 20, unitPriceMinor: 9999999 };

/** @typedef {{productId: string, sizeId: string, unitPriceMinor: number}} MenuPrice */
/** @typedef {{name: string, quantity: number, size?: string, unitPriceMinor?: number, menuPrice?: MenuPrice}} OrderItem */

/** @param {unknown} value @param {number} maxLength @returns {value is string} */
export function isItemLabel(value, maxLength) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength &&
    !/[\x00-\x1f\x7f]/.test(value);
}

/** @param {unknown} value @returns {value is number} */
export function isUnitPriceMinor(value) {
  return typeof value === "number" && Number.isSafeInteger(value) &&
    value >= 0 && value <= menuLineLimits.unitPriceMinor;
}

/** @param {unknown} value @returns {value is OrderItem[]} */
export function isOrderItems(value) {
  return Array.isArray(value) && value.length > 0 && value.length <= orderLimits.items &&
    value.every((item) => item && isItemLabel(item.name, orderLimits.name) &&
      Number.isSafeInteger(item.quantity) && item.quantity >= 1 && item.quantity <= orderLimits.quantity &&
      (item.size === undefined || isItemLabel(item.size, menuLineLimits.sizeName)) &&
      (item.unitPriceMinor === undefined || isUnitPriceMinor(item.unitPriceMinor)) &&
      (item.menuPrice === undefined || isItemLabel(item.size, menuLineLimits.sizeName) &&
        isOrderId(item.menuPrice?.productId) && isOrderId(item.menuPrice?.sizeId) &&
        isUnitPriceMinor(item.menuPrice?.unitPriceMinor)));
}

/** @param {OrderItem[]} items @returns {OrderItem[]} */
export function pickupItems(items) {
  return items.map(({ name, quantity, size, menuPrice, unitPriceMinor }) => ({
    name,
    quantity,
    size,
    unitPriceMinor: menuPrice?.unitPriceMinor ?? unitPriceMinor,
  }));
}

/** @param {unknown} value @returns {value is {revision: number, items: OrderItem[]}} */
export function isVersionedOrderItems(value) {
  return Boolean(value) && typeof value === "object" && value !== null &&
    "revision" in value && typeof value.revision === "number" && Number.isSafeInteger(value.revision) && value.revision >= 0 &&
    "items" in value && isOrderItems(value.items);
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
export function isOrderId(value) {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
}

/**
 * @param {unknown} value
 * @returns {value is (typeof ticketStatuses)[number]}
 */
export function isTicketStatus(value) {
  return ticketStatuses.some((status) => status === value);
}
