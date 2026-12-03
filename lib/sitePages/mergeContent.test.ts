import { describe, expect, it } from "vitest";
import { mergeContent } from "@/lib/sitePages/mergeContent";

// KEEP IN SYNC: identical in Tech-Vedha-frontend/lib/content/mergeContent.test.ts.
const DEFAULTS = { card: { image: { src: "", alt: "", width: 0, height: 0 } } };
const IMG = "https://media.example.com/a.png";
const DARK = "https://media.example.com/a-dark.png";

describe("mergeContent — dark-mode images", () => {
  it("keeps a safe darkSrc even though the default image has no such key", () => {
    const out = mergeContent({ card: { image: { src: IMG, alt: "A", width: 10, height: 5, darkSrc: DARK } } }, DEFAULTS);
    expect(out.card.image).toMatchObject({ src: IMG, darkSrc: DARK });
  });

  it("drops an unsafe darkSrc", () => {
    const out = mergeContent({ card: { image: { src: IMG, alt: "", width: 1, height: 1, darkSrc: "javascript:alert(1)" } } }, DEFAULTS);
    expect(out.card.image).not.toHaveProperty("darkSrc");
  });

  it("clears an unsafe darkSrc when the default declares the key", () => {
    const defaults = { image: { src: "/a.png", alt: "", width: 1, height: 1, darkSrc: "" } };
    const out = mergeContent({ image: { src: IMG, alt: "", width: 1, height: 1, darkSrc: "bad url" } }, defaults);
    expect(out.image.darkSrc).toBe("");
  });

  it("keeps a dark-only picture (no light picture) with its alt text", () => {
    const out = mergeContent({ card: { image: { src: "", alt: "Dark", width: 0, height: 0, darkSrc: DARK } } }, DEFAULTS);
    expect(out.card.image).toEqual({ src: "", alt: "Dark", width: 0, height: 0, darkSrc: DARK });
  });

  it("falls back to the default image when neither picture is usable", () => {
    const out = mergeContent({ card: { image: { src: "bad url", alt: "", width: 0, height: 0, darkSrc: "also bad" } } }, DEFAULTS);
    expect(out.card.image).toEqual(DEFAULTS.card.image);
  });
});

import { findUnsafeLinks, isLinkKey, isSafeHref } from "@/lib/sitePages/mergeContent";

describe("links", () => {
  it.each(["", "#contact", "/contact", "/#contact", "https://wa.me/919090909090", "mailto:a@b.co", "tel:+919090909090"])(
    "should accept %j",
    (href) => expect(isSafeHref(href)).toBe(true),
  );

  it.each(["javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,x", "//evil.example", "http://x.example", "vbscript:x", "/a b"])(
    "should refuse %j",
    (href) => expect(isSafeHref(href)).toBe(false),
  );

  it("should treat only href fields as links, not labels ending in Link", () => {
    expect(["href", "homeHref", "buttonLink"].every(isLinkKey)).toBe(true);
    expect(["skipLink", "whatsappLink", "emailLink", "label"].some(isLinkKey)).toBe(false);
  });

  it("should keep the default for an unsafe link and the saved value for a safe one", () => {
    const defaults = { hero: { primaryCta: { label: "Start", href: "/contact" }, secondaryCta: { href: "/services" } } };
    const out = mergeContent(
      { hero: { primaryCta: { label: "Go", href: "javascript:alert(1)" }, secondaryCta: { href: " /about " } } },
      defaults,
    );
    expect(out.hero.primaryCta).toEqual({ label: "Go", href: "/contact" });
    expect(out.hero.secondaryCta.href).toBe("/about");
  });

  it("should list the path of every unsafe link", () => {
    expect(
      findUnsafeLinks({ hero: { primaryCta: { href: "javascript:alert(1)" } }, items: [{ href: "/ok" }, { buttonLink: "data:x" }] }),
    ).toEqual(["hero.primaryCta.href", "items.2.buttonLink"]);
  });
});

import { upgradeLegacySite } from "@/lib/sitePages/mergeContent";

describe("upgradeLegacySite", () => {
  const links = [{ label: "About", href: "/about" }];
  it("moves the two old footer columns into the list", () => {
    const raw = { name: "X", footer: { text: "t", servicesTitle: "S", serviceLinks: links, companyTitle: "C", companyLinks: [] } };
    expect(upgradeLegacySite(raw)).toEqual({
      name: "X",
      footer: { text: "t", columns: [{ title: "S", links }, { title: "C", links: [] }] },
    });
  });
  it("leaves a document with columns alone", () => {
    const raw = { footer: { columns: [{ title: "S", links }] } };
    expect(upgradeLegacySite(raw)).toBe(raw);
  });
  it("keeps the default for a missing part", () => {
    expect(upgradeLegacySite({ footer: { companyTitle: "C" } })).toEqual({ footer: { columns: [{}, { title: "C" }] } });
  });
});
