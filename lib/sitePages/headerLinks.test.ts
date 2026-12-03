import { describe, expect, it } from "vitest";
import { findNewMissingHeaderLinks, isKnownHref } from "./headerLinks";
import DEFAULTS from "@/data/siteContentDefaults.json";

const slugs = new Set(["app-development", "digital-marketing"]);
const site = (href: string) => ({ header: { menuServices: [{ href, offerings: [{ href: "" }] }] } });

describe("header links", () => {
  it.each(["/", "/about/", "/contact?x=1#form", "/#why", "#why", "/services/app-development", "https://x.com/a", "tel:+91", "/brand/a.pdf"])(
    "should accept %s",
    (href) => expect(isKnownHref(href, slugs)).toBe(true),
  );
  it.each(["/missing", "/services/missing", "/services/app-development/x", "/about/../missing"])("should refuse %s", (href) =>
    expect(isKnownHref(href, slugs)).toBe(false),
  );
  it("should accept every bundled header link", () => {
    expect(findNewMissingHeaderLinks({}, DEFAULTS.site, slugs)).toEqual([]);
  });
  it("should report new bad links but not ones already saved", () => {
    expect(findNewMissingHeaderLinks(site("/about"), site("/services/nope"), slugs)).toEqual(["/services/nope"]);
    expect(findNewMissingHeaderLinks(site("/old"), site("/old"), slugs)).toEqual([]);
    expect(findNewMissingHeaderLinks({}, { header: { links: [{ children: [{ href: "/nope" }] }] } }, slugs)).toEqual(["/nope"]);
  });
});
