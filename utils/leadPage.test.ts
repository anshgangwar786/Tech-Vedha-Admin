import { describe, expect, it } from "vitest";
import { leadPage, pageLabel } from "./leadPage";

describe("pageLabel", () => {
  it("names the fixed pages", () => {
    expect(pageLabel("/")).toBe("Home page");
    expect(pageLabel("/contact")).toBe("Contact page");
    expect(pageLabel("/about/")).toBe("About page");
  });
  it("names service pages by their own name, else by the slug", () => {
    expect(pageLabel("/services/seo", "SEO")).toBe("Service page: SEO");
    expect(pageLabel("/services/app-development")).toBe("Service page: App Development");
  });
  it("keeps unknown paths readable", () => {
    expect(pageLabel("/blog/x", "Post")).toBe("Post (/blog/x)");
    expect(pageLabel("/blog/x")).toBe("/blog/x");
  });
});

describe("leadPage", () => {
  it("reads new and older leads", () => {
    expect(leadPage({ Page: "Service page: SEO", "Page URL": "/services/seo" })).toBe("Service page: SEO");
    expect(leadPage({ Page: "/" })).toBe("Home page");
    expect(leadPage(null)).toBe("");
  });
});
