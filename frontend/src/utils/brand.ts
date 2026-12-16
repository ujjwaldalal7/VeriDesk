/**
 * Colours that earlier versions assigned to every new organisation. They mean
 * "never customised", so the app shows the VeriDesk palette (logo blue + green).
 */
const AUTO_ASSIGNED = new Set(["#1E40AF", "#3B82F6", "#4F46E5", "#06B6D4", "#0B7A6D", "#3DD6A0"]);

export const DEFAULT_PRIMARY = "#1463F3";
export const DEFAULT_SECONDARY = "#22C38E";

const isCustom = (color?: string | null): color is string =>
  Boolean(color) && !AUTO_ASSIGNED.has(color!.toUpperCase());

export const resolvePrimary = (color?: string | null) => (isCustom(color) ? color : DEFAULT_PRIMARY);
export const resolveSecondary = (color?: string | null) => (isCustom(color) ? color : DEFAULT_SECONDARY);
