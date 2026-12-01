// One-off data fix: stores the saved WhatsApp number (Site & Menus, "site" page → whatsappNumber) as digits only,
// e.g. "+91 90909 09090" → "919090909090", the one format every screen now saves.
// Safe to run any number of times; it changes nothing when the value is already canonical, empty or not a valid number.
//
//   npx tsx scripts/normalize-whatsapp-number.ts            (shows what would change)
//   npx tsx scripts/normalize-whatsapp-number.ts --apply    (saves it)
//
// After --apply, restart or redeploy the admin (or save Site & Menus once) so the website picks up the new value.

import { PrismaClient, type Prisma } from "@prisma/client";
import { canonicalWhatsApp } from "../lib/sitePages/contactFormats";

const prisma = new PrismaClient();
const apply = process.argv.includes("--apply");

async function main() {
  const row = await prisma.jmtSitePage.findUnique({ where: { key: "site" }, select: { content: true } });
  const content = row?.content;
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    console.log('No saved "site" page: nothing to change.');
    return;
  }
  const current = (content as Record<string, unknown>).whatsappNumber;
  if (typeof current !== "string") {
    console.log("No WhatsApp number saved: nothing to change.");
    return;
  }
  const next = canonicalWhatsApp(current);
  if (next === current) {
    console.log(`WhatsApp number already canonical: ${JSON.stringify(current)}`);
    return;
  }
  console.log(`WhatsApp number: ${JSON.stringify(current)} → ${JSON.stringify(next)}`);
  if (!apply) {
    console.log("Dry run. Re-run with --apply to save.");
    return;
  }
  await prisma.jmtSitePage.update({
    where: { key: "site" },
    data: { content: { ...(content as Prisma.JsonObject), whatsappNumber: next } },
  });
  console.log("Saved.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
