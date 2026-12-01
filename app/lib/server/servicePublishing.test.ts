import { describe, expect, it } from "vitest";
import { addedServiceSlugs } from "@/lib/sitePages/serviceSlugs";
import { publicServicesCatalogue } from "./servicePublishing";

const items = [{ id: "apps", slug: "app-development" }];
const added = (doc: Record<string, unknown>) => doc.added as { title: string; slug: string; summary: string; page: boolean }[];

describe("publicServicesCatalogue", () => {
  it("drops draft added services (SPC-03), keeps the built-in ones", () => {
    const doc = publicServicesCatalogue({
      items,
      added: [
        { title: "Secret launch", slug: "", summary: "Not announced yet", page: false },
        { title: "Cloud", slug: "", summary: "Live", page: true },
      ],
    });
    expect(doc.items).toEqual(items);
    expect(added(doc).map((s) => s.title)).toEqual(["Cloud"]);
    expect(JSON.stringify(doc)).not.toContain("Secret launch");
    expect(JSON.stringify(doc)).not.toContain("Not announced yet");
  });

  it("treats anything but page === true as a draft", () => {
    const doc = publicServicesCatalogue({ items, added: [{ title: "A", slug: "", summary: "", page: "true" }, { title: "B", slug: "", summary: "" }] });
    expect(added(doc)).toEqual([]);
  });

  it("keeps a live service's address when an earlier draft shared its name", () => {
    const full = { items, added: [{ title: "Cloud", slug: "", summary: "", page: false }, { title: "Cloud", slug: "", summary: "", page: true }] };
    const doc = publicServicesCatalogue(full);
    expect(added(doc)[0].slug).toBe("cloud-2");
    // The website recomputes the slugs from what it receives: it must land on the same address.
    expect(addedServiceSlugs(["apps", "app-development"], added(doc))).toEqual(["cloud-2"]);
  });
});

import { sameLiveCatalogue } from "./servicePublishing";

describe("sameLiveCatalogue", () => {
  const base = {
    items: [{ id: "marketing", slug: "digital-marketing", title: "Digital Marketing", summary: "SEO" }],
    added: [
      { title: "Draft one", slug: "", summary: "", page: false },
      { title: "Live one", slug: "", summary: "", page: true },
    ],
  };

  it("should allow edits to draft services", () => {
    const after = { ...base, added: [{ ...base.added[0], summary: "changed" }, base.added[1]] };
    expect(sameLiveCatalogue(base, after)).toBe(true);
  });

  it("should catch a renamed built-in service (BUG-12)", () => {
    const after = { ...base, items: [{ ...base.items[0], title: "Hacked" }] };
    expect(sameLiveCatalogue(base, after)).toBe(false);
  });

  it("should catch edits to a live added service and publishing a draft", () => {
    expect(sameLiveCatalogue(base, { ...base, added: [base.added[0], { ...base.added[1], summary: "x" }] })).toBe(false);
    expect(sameLiveCatalogue(base, { ...base, added: [{ ...base.added[0], page: true }, base.added[1]] })).toBe(false);
  });
});
