import { expect, test, type Page } from "@playwright/test";

const PANEL_EMAIL = process.env.KIRBY_USER_EMAIL ?? "admin@kirby-field-code.test";
const PANEL_PASSWORD = process.env.KIRBY_USER_PASSWORD ?? "playwright";

// `assets/index.js` with CodeMirror, not the `index.js` that every view loads
const EDITOR = /\/plugins\/grommasdietz\/field-code\/[^/]+\/index\.js$/;

const errors: string[] = [];

const field = (page: Page, name: string) =>
  page.locator(`.k-code-field.k-field-name-${name} .k-code-input`);

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/panel/login");
  await page.getByLabel("Email").fill(PANEL_EMAIL);
  await page.getByLabel("Password").fill(PANEL_PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator(".k-panel-menu")).toBeVisible();
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test("the editor is only loaded for a code field", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));

  await page.goto("/panel/site");
  await expect(page.locator(".k-site-view")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(requests.filter((url) => EDITOR.test(url))).toEqual([]);

  await page.goto("/panel/pages/about");
  await expect(field(page, "html").locator(".cm-editor")).toBeVisible();
  await expect(field(page, "css").locator(".cm-editor")).toBeVisible();
  // both fields share one module
  expect(requests.filter((url) => EDITOR.test(url))).toHaveLength(1);
});

test("code can be written, filled by the buttons and saved", async ({ page }) => {
  await page.goto("/panel/pages/about");

  const html = field(page, "html");
  await html.locator(".cm-content").click();
  await page.keyboard.type("<h1>");
  await expect(html.locator(".cm-content")).toContainText("<h1></h1>");
  await html.getByRole("button", { name: "Title" }).click();
  await expect(html.locator(".cm-content")).toContainText("<h1>{{ title }}</h1>");

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeHidden();
  await page.reload();
  await expect(html.locator(".cm-content")).toContainText("<h1>{{ title }}</h1>");
});

test("a snippet opens inside the code and can be changed", async ({ page }) => {
  await page.goto("/panel/pages/about");

  const html = field(page, "html");
  await html.locator(".cm-content").first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("{{> footer }}");
  await html.locator(".cm-code-part-toggle").click();

  const part = html.locator(".cm-code-part");
  await expect(part.locator(".cm-content")).toContainText("<footer>Playground</footer>");
  await part.getByRole("button", { name: "Change" }).click();
  await expect(part.locator(".cm-content")).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Changed");
  await expect(part.locator(".cm-content")).toContainText("Changed");
});

test("a click before the editor is loaded puts the cursor into the code", async ({ page }) => {
  let load = () => {};
  const loaded = new Promise<void>((resolve) => (load = resolve));
  await page.route(EDITOR, async (route) => {
    await loaded;
    await route.continue();
  });
  await page.goto("/panel/pages/about");

  const css = field(page, "css");
  await css.click();
  await expect(css.locator(".cm-editor")).toHaveCount(0);
  load();
  await expect(css.locator(".cm-content")).toBeFocused();
  await page.keyboard.type("h1 {");
  await expect(css.locator(".cm-content")).toContainText("h1 {}");
});

test("the editor does not take the focus from another field", async ({ page }) => {
  let load = () => {};
  const loaded = new Promise<void>((resolve) => (load = resolve));
  await page.route(EDITOR, async (route) => {
    await loaded;
    await route.continue();
  });
  await page.goto("/panel/pages/about");

  await field(page, "css").click();
  const text = page.locator(".k-field-name-text input");
  await text.click();
  load();
  await expect(field(page, "css").locator(".cm-editor")).toBeVisible();
  await expect(text).toBeFocused();
});

test("a view can be left before the editor is loaded", async ({ page }) => {
  let load = () => {};
  const loaded = new Promise<void>((resolve) => (load = resolve));
  await page.route(EDITOR, async (route) => {
    await loaded;
    await route.continue();
  });
  await page.goto("/panel/pages/about");
  await expect(field(page, "css")).toBeVisible();

  await page.getByRole("link", { name: "Playground", exact: true }).first().click();
  await expect(page.locator(".k-site-view")).toBeVisible();
  const response = page.waitForResponse(EDITOR);
  load();
  await (await response).finished();
  await expect(page.locator(".cm-editor")).toHaveCount(0);
});

test("a missing editor is explained", async ({ page }) => {
  const saved: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/changes/save")) {
      saved.push(request.url());
    }
  });
  await page.route(EDITOR, (route) => route.abort());
  await page.goto("/panel/pages/about");

  await expect(field(page, "css")).toContainText("The editor could not be loaded");
  await page.waitForLoadState("networkidle");
  expect(saved).toEqual([]);
});

test("the inspector of the code is the one for other plugins", async ({ page }) => {
  await page.goto("/panel/pages/about/preview/form");

  const css = field(page, "css");
  await css.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("body {");
  const inspector = page.frameLocator(".k-preview-browser-iframe.is-active").locator("code-inspector");
  await expect(async () => {
    await page.mouse.move(0, 0);
    await css.locator(".cm-line").first().hover({ position: { x: 12, y: 8 } });
    await expect(inspector).toHaveCount(1, { timeout: 500 });
  }).toPass();

  await page.evaluate(() => {
    // @ts-expect-error the global of the Panel has no types here
    window.panel.plugins.thirdParty.codeInspect.hide();
  });
  await expect(inspector).toHaveCount(0);
});
