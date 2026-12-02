import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";

const password = process.env.PRESSGO_BROWSER_TEST_PASSWORD;
if (!password) throw new Error("Supply the disposable fixture password via PRESSGO_BROWSER_TEST_PASSWORD");

const accounts = [
  ["admin@pressgo.com", "/admin/dashboard"],
  ["owner@freshwash.com", "/owner/dashboard"],
  ["driver@pressgo.com", "/driver/dashboard"],
  ["kithsiri@pressgo.com", "/customer/dashboard"],
];

async function checkNavigation(page, width) {
  await page.setViewportSize({ width, height: 720 });
  const menu = page.getByRole("button", { name: "Open navigation menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Navigation" });
  await dialog.waitFor();
  assert.equal(await dialog.getByLabel("Close navigation menu").evaluate(el => el === document.activeElement), true);
  await page.keyboard.press("Tab");
  assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await menu.evaluate(el => el === document.activeElement), true);

  const bell = page.getByRole("button", { name: "Toggle notifications" });
  await bell.click();
  const panel = page.getByRole("region", { name: "Notifications" });
  await panel.waitFor();
  const bounds = await panel.boundingBox();
  assert(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width && bounds.y + bounds.height <= 720);
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  assert.equal(await bell.evaluate(el => el === document.activeElement), true);
}

async function checkFormLabels(page, dashboard) {
  async function assertLabels() {
    const missing = await page.locator("main input:visible, main select:visible, main textarea:visible").evaluateAll(
      nodes => nodes.filter(el => !el.labels?.length && !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby"))
        .map(el => el.name || el.tagName)
    );
    assert.deepEqual(missing, [], "Unlabelled controls on " + new URL(page.url()).pathname);
  }
  if (dashboard === "/owner/dashboard") {
    await page.getByRole("button", { name: "Edit Service" }).first().click();
    await page.getByLabel("Service Name", { exact: true }).last().waitFor();
    await assertLabels();
  }
  if (dashboard === "/admin/dashboard") {
    await page.goto("/admin/deliveries");
    await page.getByLabel("Driver", { exact: true }).waitFor();
    await assertLabels();
    await page.goto("/admin/shops");
    await page.getByRole("button", { name: "Edit Shop" }).first().click();
    await page.getByLabel("Shop Name", { exact: true }).last().waitFor();
    await assertLabels();
    await page.goto("/admin/users");
    await page.getByLabel(/Change Role for/).first().waitFor();
    await assertLabels();
  }
}

async function bookPickup(page) {
  await page.goto("/");
  await page.locator('a[href^="/laundries/"]').first().click();
  await page.getByRole("button", { name: /^Add .* to order$/i }).first().click();
  await page.locator("#pickup-address").fill("Browser acceptance pickup");
  const tomorrow = new Date(Date.now() + 86400000);
  await page.locator("#pickup-date").fill(tomorrow.toISOString().slice(0, 10) + "T15:00");
  // Lose the response after the API commits, then submit the unchanged form again.
  let firstOrderId;
  await page.route("**/api/orders", async route => {
    const first = await route.fetch();
    assert.equal(first.status(), 201);
    firstOrderId = (await first.json()).order.id;
    await route.abort("connectionreset");
  }, { times: 1 });
  const submit = page.getByRole("button", { name: "Place Order" });
  await submit.click();
  await page.getByText("Unable to place the order right now.").waitFor();
  const created = page.waitForResponse(r => new URL(r.url()).pathname === "/api/orders" && r.request().method() === "POST");
  await submit.click();
  const response = await created;
  assert.equal(response.status(), 200);
  const { order } = await response.json();
  assert.equal(order.id, firstOrderId);
  await page.goto("/orders/" + order.id);
  await page.getByText("Browser acceptance pickup", { exact: true }).first().waitFor();
}

const server = await preview({ preview: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const baseURL = "http://127.0.0.1:" + server.httpServer.address().port;
  for (const [email, dashboard] of accounts) {
    const context = await browser.newContext({ baseURL });
    try {
      await context.route("**/*", route => {
        const host = new URL(route.request().url()).hostname;
        return ["localhost", "127.0.0.1"].includes(host) ? route.continue() : route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      await page.goto("/login");
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Login" }).click();
      await page.waitForURL(baseURL + dashboard);
      for (const width of [390, 1280]) await checkNavigation(page, width);
      await checkFormLabels(page, dashboard);
      await page.getByRole("button", { name: "Open navigation menu" }).click();
      await page.getByRole("link", { name: "My profile" }).click();
      await page.waitForFunction(() => location.pathname === "/profile" && document.activeElement.id === "main-content");
      if (dashboard === "/customer/dashboard") await bookPickup(page);
      console.log("Verified " + dashboard + " at phone and desktop widths");
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
