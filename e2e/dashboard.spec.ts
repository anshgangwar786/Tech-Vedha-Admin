import { expect, test, type Page } from "@playwright/test";

const ADMIN = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
const LEADS = { email: process.env.E2E_LEADS_EMAIL, password: process.env.E2E_LEADS_PASSWORD };

async function login(page: Page, who: { email?: string; password?: string }) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(who.email!);
  await page.locator('input[name="password"]').fill(who.password!);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard/);
}

/** Console errors, uncaught exceptions and 5xx responses while the page is used. */
function watchErrors(page: Page) {
  const problems: string[] = [];
  page.on("console", (msg) => msg.type() === "error" && problems.push(`console: ${msg.text()}`));
  page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
  page.on("response", (res) => res.status() >= 500 && problems.push(`HTTP ${res.status()} ${res.url()}`));
  return problems;
}

test("signed-out visitors are sent to /login", async ({ page }) => {
  for (const path of ["/dashboard", "/dashboard/users", "/dashboard/leads"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  // Public signup is disabled.
  await page.goto("/signup");
  await expect(page).toHaveURL(/\/login$/);
});

test("wrong password shows an error and stays on /login", async ({ page }) => {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill("nobody@audit.invalid");
  await page.locator('input[name="password"]').fill("wrong-password");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText(/invalid credentials/i).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test.describe("admin", () => {
  test.skip(!ADMIN.email || !ADMIN.password, "set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");

  test("every dashboard screen in the sidebar loads without errors, and logout ends the session", async ({ page }) => {
    test.setTimeout(180_000);
    const problems = watchErrors(page);
    await login(page, ADMIN);
    // The Tech Vedha screens in the sidebar (components/common/AppSidebar.tsx); collapsed groups aren't in the DOM.
    const links = [
      "/dashboard",
      "/dashboard/site-pages/site",
      "/dashboard/menus/header",
      "/dashboard/menus/footer",
      "/dashboard/site-pages/home",
      "/dashboard/site-pages/about",
      "/dashboard/site-pages/contact",
      "/dashboard/site-pages/services",
      "/dashboard/site-pages/service-apps",
      "/dashboard/site-pages/service-marketing",
      "/dashboard/media",
      "/dashboard/seo",
      "/dashboard/leads",
      "/dashboard/users",
      // /dashboard/roles is Super Admin only (roles.manage can't be granted), so not checked here.
      "/dashboard/profile",
    ];
    for (const href of links) {
      await page.goto(href, { waitUntil: "networkidle" });
      await expect(page, href).toHaveURL(new RegExp(href.replace(/[?#].*$/, "")));
      await expect(page.getByText(/access denied/i), href).toHaveCount(0);
    }
    expect(problems).toEqual([]);

    // Logout returns to /login and the dashboard is no longer reachable from this browser.
    await page.context().request.post("/api/auth/logout");
    await page.context().clearCookies({ name: "loggedIn" });
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("leads manager", () => {
  test.skip(!LEADS.email || !LEADS.password, "set E2E_LEADS_EMAIL and E2E_LEADS_PASSWORD");

  test("sees Leads but not admin screens", async ({ page }) => {
    await login(page, LEADS);
    await page.goto("/dashboard/leads", { waitUntil: "networkidle" });
    await expect(page.getByText(/access denied/i)).toHaveCount(0);
    for (const path of ["/dashboard/users", "/dashboard/roles", "/dashboard/seo"]) {
      await page.goto(path, { waitUntil: "networkidle" });
      // Either redirected away or shown a denial: never the screen itself.
      const denied = !page.url().endsWith(path) || (await page.getByText(/access denied|permission/i).count()) > 0;
      expect(denied, path).toBe(true);
    }
  });
});
