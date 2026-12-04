/** India Standard Time (UTC+5:30, no daylight saving): "today" means the team's day, not the server's. */
const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The India date of `when`, as "YYYY-MM-DD". */
export function istDay(when: Date): string {
  return new Date(when.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Midnight India time, `daysAgo` days before today. */
export function istStartOfDay(daysAgo = 0, now = Date.now()): Date {
  const ist = now + IST_OFFSET_MS;
  return new Date(ist - (ist % DAY_MS) - IST_OFFSET_MS - daysAgo * DAY_MS);
}
