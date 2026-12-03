import { JOIN_LEAD_SOURCE } from "@/utils/joinForm";

// MySQL compares leadSource case- and accent-insensitively, so a plain `===`
// would miss values the database treats as the Join Our Crew source.
const fold = (value: string) =>
  value.normalize("NFKD").replace(/\p{M}/gu, "").trim().toLowerCase();

/**
 * True if the database would treat this value as the Join Our Crew source.
 * Applications are permission-separated from leads by this source, so it can
 * only be set by the verified /api/lead/join route.
 */
export function isJoinSource(value: unknown): boolean {
  return typeof value === "string" && fold(value) === fold(JOIN_LEAD_SOURCE);
}

/** leads.leadSource is VARCHAR(191). */
export const MAX_LEAD_SOURCE = 191;

/** Why a lead can't be given this source, or null when it can. "Join" alone is refused too: it reads as an application. */
export function leadSourceError(value: unknown): string | null {
  if (typeof value !== "string") return "Lead source must be text";
  if (value.trim().length > MAX_LEAD_SOURCE) return `Lead source must be ${MAX_LEAD_SOURCE} characters or fewer`;
  if (isJoinSource(value) || ["join", "join us", "join our crew"].includes(fold(value))) return "That lead source is reserved";
  return null;
}
