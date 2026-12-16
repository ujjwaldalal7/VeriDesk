/**
 * Earlier versions handed every new organisation these colours automatically.
 * They mean "never customised", so generated documents and emails use the
 * VeriDesk palette (the logo blue and green) instead.
 */
const AUTO_ASSIGNED = new Set(["#1E40AF", "#3B82F6", "#4F46E5", "#06B6D4", "#0B7A6D", "#3DD6A0"]);

export const DEFAULT_PRIMARY = "#1463f3";
export const DEFAULT_SECONDARY = "#22c38e";

const isHex = (value?: string | null): value is string => Boolean(value && /^#[0-9a-fA-F]{6}$/.test(value));

export const resolvePrimary = (value?: string | null): string =>
  isHex(value) && !AUTO_ASSIGNED.has(value.toUpperCase()) ? value : DEFAULT_PRIMARY;

export const resolveSecondary = (value?: string | null): string =>
  isHex(value) && !AUTO_ASSIGNED.has(value.toUpperCase()) ? value : DEFAULT_SECONDARY;
