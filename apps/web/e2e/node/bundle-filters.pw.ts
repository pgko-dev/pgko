import { expect, test, type Page } from "@playwright/test";

import { bundle, songs } from "../fixtures/bundle";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/me", (route) => route.fulfill({ json: { user: null } }));
});

async function mockSuggestions(page: Page) {
  const queries: URLSearchParams[] = [];
  await page.route("**/api/bundles/tag-suggestions*", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    queries.push(params);
    const term = params.get("q") ?? "";
    const items = term
      ? ["remix", "original", "orchestral"].filter((tag) => tag.includes(term))
      : params.get("cursor")
        ? ["next page tag"]
        : Array.from({ length: 20 }, (_, index) => `tag ${index}`);
    await route.fulfill({
      json: {
        items,
        nextCursor: !term && !params.get("cursor") ? "next-page" : null,
      },
    });
  });
  return queries;
}

test("filter clicks fetch immediately and slow changes use the nav progress bar", async ({
  page,
}) => {
  const filterResponse = Promise.withResolvers<void>();
  await page.route("**/api/bundles?*", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const isFiltered = params.has("diff");
    if (isFiltered && !params.has("q")) await filterResponse.promise;

    let result = bundle;
    if (params.has("q")) {
      result = { ...bundle, id: "00000000-0000-4000-8001-000000000001", title: "Search result" };
    } else if (isFiltered) {
      result = {
        ...bundle,
        id: "00000000-0000-4000-8001-000000000002",
        title: "Filtered collection",
      };
    }

    await route.fulfill({ json: { bundles: [result], nextCursor: null } });
  });

  await page.clock.install();
  await page.goto("/e2e/browser/bundle-filters.html");
  const progress = page.getByRole("progressbar");
  const previousResult = page.getByRole("link", { name: bundle.title!, exact: true });
  await expect(previousResult).toBeVisible();
  await page.getByRole("button", { name: "Difficulty", exact: true }).click();
  const master = page.getByRole("button", { name: "MASTER", exact: true });
  await expect(master).toBeVisible();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);

  try {
    const request = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.pathname === "/api/bundles" && url.searchParams.get("diff") === "3";
    });
    await master.press("Space");
    await request;
    await expect(progress).toHaveCount(0);
    await page.clock.runFor(150);
    await expect(progress).toHaveJSProperty("position", -1);
    await expect(previousResult).toBeVisible();
  } finally {
    filterResponse.resolve();
    await page.clock.resume();
  }

  await page.keyboard.press("Escape");
  const filteredResult = page.getByRole("link", { name: "Filtered collection", exact: true });
  await expect(filteredResult).toBeVisible();
  await expect(progress).toHaveCount(0);

  const search = page.getByRole("textbox", { name: /search/i });
  await search.fill("song");
  await expect(page.getByRole("link", { name: "Search result", exact: true })).toBeVisible();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);

  try {
    await page.getByRole("button", { name: "Clear search", exact: true }).press("Enter");
    await expect(filteredResult).toBeVisible();
    await search.fill("another");
    await expect(filteredResult).toBeVisible();
    await expect(progress).toHaveCount(0);
  } finally {
    await page.clock.resume();
  }
});

test("quick filters serialize combined criteria and Enter tags without a video filter", async ({
  page,
}) => {
  const requests: URLSearchParams[] = [];
  await page.route("**/api/bundles*", async (route) => {
    requests.push(new URL(route.request().url()).searchParams);
    await route.fulfill({ json: { bundles: [], nextCursor: null } });
  });
  await mockSuggestions(page);
  await page.goto("/e2e/browser/bundle-filters.html");
  await expect(page.getByRole("button", { name: "Has video" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Creator" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Constant", exact: true })).toHaveCount(0);
  const difficultyButton = page.getByRole("button", { name: "Difficulty", exact: true });
  await difficultyButton.click();
  const worldsEnd = page.getByRole("button", { name: "WORLD’S END", exact: true });
  await worldsEnd.press("Space");
  await expect.poll(() => requests.at(-1)?.getAll("diff")).toEqual(["4"]);
  await worldsEnd.press("Space");
  await page.getByRole("button", { name: "MASTER", exact: true }).click();
  await page.getByRole("button", { name: "ULTIMA", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(difficultyButton.getByText("2", { exact: true })).toBeVisible();
  await expect.poll(() => requests.at(-1)?.getAll("diff")).toEqual(["3", "5"]);

  const levelButton = page.getByRole("button", { name: "Level", exact: true });
  await levelButton.click();
  const levelPopup = page.getByRole("dialog", { name: "Level", exact: true });
  await expect(levelPopup.locator('[aria-pressed="false"]')).toHaveCount(26);
  const level7 = levelPopup.getByRole("button", { name: "7", exact: true });
  const level7Plus = levelPopup.getByRole("button", { name: "7+", exact: true });
  await level7Plus.press("Space");
  await expect(level7Plus).toHaveAttribute("aria-pressed", "true");
  await expect(level7Plus).toBeFocused();
  await expect(level7).toHaveAttribute("aria-pressed", "false");
  await levelPopup.getByRole("button", { name: "Other", exact: true }).click();
  await expect(levelPopup.getByRole("button", { name: "WORLD’S END" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(levelButton).toBeFocused();
  await expect(levelButton.getByText("2", { exact: true })).toBeVisible();
  await expect.poll(() => requests.at(-1)?.getAll("level")).toEqual(["7+", "other"]);
  const levelChip = page.getByRole("button", { name: "Remove 7+ filter", exact: true });
  await expect(levelChip).toHaveText("7+");
  await levelChip.click();
  await expect.poll(() => requests.at(-1)?.getAll("level")).toEqual(["other"]);

  await page.getByRole("button", { name: "Tags", exact: true }).click();
  const tag = page.getByRole("combobox", { name: "Tags", exact: true });
  await tag.fill("Remix");
  await expect.poll(() => requests.at(-1)?.getAll("tag")).toEqual([]);
  await tag.press("Enter");
  await expect.poll(() => requests.at(-1)?.getAll("tag")).toEqual(["remix"]);
  await tag.fill(" remix ");
  await tag.press("Enter");
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Remove remix filter", exact: true }),
  ).toHaveCount(1);
  await tag.fill("a");
  await tag.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Tag must be at least 3 characters.");
  await tag.fill("invalid!");
  await tag.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(
    "Tag can only contain lowercase letters (a–z), numbers (0–9), and spaces.",
  );
  await tag.fill("original");
  await tag.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await expect(tag).toHaveValue("original");
  await tag.press("Enter");
  await expect.poll(() => requests.at(-1)?.getAll("tag")).toEqual(["remix", "original"]);
  await page.keyboard.press("Escape");

  await page.getByRole("textbox", { name: "Search…" }).fill("song");
  await expect.poll(() => requests.at(-1)?.get("q")).toBe("song");
  expect({
    ...Object.fromEntries(requests.at(-1)!),
    tag: requests.at(-1)!.getAll("tag"),
    diff: requests.at(-1)!.getAll("diff"),
    level: requests.at(-1)!.getAll("level"),
  }).toEqual({
    diff: ["3", "5"],
    level: ["other"],
    tag: ["remix", "original"],
    q: "song",
    sort: "reuploadedAt",
    order: "desc",
  });
  await page.getByRole("button", { name: "Remove remix filter", exact: true }).click();
  await expect.poll(() => requests.at(-1)?.getAll("tag")).toEqual(["original"]);

  await page.getByRole("button", { name: "Tags", exact: true }).click();
  for (let index = 0; index < 7; index++) {
    await tag.fill(`custom ${index}`);
    await tag.press("Enter");
  }
  await tag.fill("original");
  await tag.press("Enter");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await tag.fill("too many");
  await tag.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("You can add up to 8 tags.");
  await expect.poll(() => requests.at(-1)?.getAll("tag").length).toBe(8);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect.poll(() => requests.at(-1)?.get("diff")).toBeNull();
  expect(Object.fromEntries(requests.at(-1)!)).toEqual({
    q: "song",
    sort: "reuploadedAt",
    order: "desc",
  });
});

test("filters and popovers fit a narrow screen in both themes", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  await page.route("**/api/bundles*", (route) =>
    route.fulfill({ json: { bundles: [], nextCursor: null } }),
  );
  await mockSuggestions(page);
  await page.goto("/e2e/browser/bundle-filters.html");
  await expect(page).toHaveTitle("Bundle filters");
  for (const theme of ["Light", "Dark"]) {
    await page.getByRole("button", { name: theme, exact: true }).click();
    for (const filter of ["Difficulty", "Level", "Tags"]) {
      await page.getByRole("button", { name: filter, exact: true }).click();
      const popup = page.getByRole("dialog", { name: filter, exact: true });
      await expect(popup).toBeVisible();
      await expect(popup).toHaveCSS("opacity", "1");
      const bounds = await popup.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
      if (filter === "Tags") {
        await expect(page.getByRole("option")).toHaveCount(20);
        await page.screenshot({ path: testInfo.outputPath(`mobile-${theme}.png`) });
      }
      if (filter === "Level") {
        await expect(popup.locator('[aria-pressed="false"]')).toHaveCount(26);
        const level = popup.getByRole("button", { name: "7+", exact: true });
        const other = popup.getByRole("button", { name: "Other", exact: true });
        await level.click();
        await other.click();
        await expect(level).toHaveAttribute("aria-pressed", "true");
        await page.screenshot({ path: testInfo.outputPath(`mobile-level-${theme}.png`) });
        await other.click();
        await level.click();
      }
      await page.keyboard.press("Escape");
      await expect(popup).toBeHidden();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  expect(pageErrors).toEqual([]);
});

test("suggestions load more on scroll, reset on search, and support keyboard selection", async ({
  page,
}) => {
  await page.route("**/api/bundles*", (route) =>
    route.fulfill({ json: { bundles: [], nextCursor: null } }),
  );
  const queries = await mockSuggestions(page);
  await page.goto("/e2e/browser/bundle-filters.html");
  await page.getByRole("button", { name: "Tags", exact: true }).click();
  await expect(page.getByRole("option")).toHaveCount(20);
  await page.locator('[data-slot="scroll-area-viewport"]').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(page.getByRole("option", { name: "next page tag" })).toBeVisible();
  expect(queries.at(-1)?.get("cursor")).toBe("next-page");
  const input = page.getByRole("combobox", { name: "Tags" });
  await input.fill("ori");
  await expect(page.getByRole("option", { name: "original" })).toBeVisible();
  expect(queries.at(-1)?.get("cursor")).toBeNull();
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Remove original filter", exact: true }),
  ).toBeVisible();
  await expect(input).toHaveValue("");
});

test("sorter and filters share space then wrap as independent groups", async ({
  page,
}, testInfo) => {
  await page.route("**/api/bundles*", (route) =>
    route.fulfill({ json: { bundles: [], nextCursor: null } }),
  );
  await mockSuggestions(page);
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto("/e2e/browser/bundle-filters.html");
  const sorter = page.getByTestId("bundle-sorter");
  const filters = page.getByTestId("bundle-filters");
  expect((await sorter.boundingBox())!.y).toBe((await filters.boundingBox())!.y);
  const controls = [
    page.getByRole("button", { name: "Toggle sort order" }),
    sorter.getByRole("combobox"),
    page.getByRole("button", { name: "Difficulty", exact: true }),
    page.getByRole("button", { name: "Level", exact: true }),
    page.getByRole("button", { name: "Tags", exact: true }),
  ];
  for (let index = 1; index < controls.length; index++) {
    const previous = (await controls[index - 1]!.boundingBox())!;
    const current = (await controls[index]!.boundingBox())!;
    expect(current.x - previous.x - previous.width).toBeCloseTo(8);
  }
  await page.getByRole("button", { name: "Tags", exact: true }).click();
  await expect(page.getByRole("option")).toHaveCount(20);
  await expect(page.getByRole("dialog")).toHaveCSS("opacity", "1");
  await page.screenshot({ path: testInfo.outputPath("desktop-tags.png") });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Level", exact: true }).click();
  const levels = page.getByRole("dialog", { name: "Level", exact: true });
  for (const name of ["6", "7", "7+", "13+", "15+", "Other"]) {
    await levels.getByRole("button", { name, exact: true }).click();
  }
  await expect(levels).toHaveCSS("opacity", "1");
  await page.screenshot({ path: testInfo.outputPath("desktop-level.png") });
  await page.keyboard.press("Escape");
  await expect(levels).toBeHidden();
  await page.setViewportSize({ width: 420, height: 800 });
  expect((await sorter.boundingBox())!.y).toBeLessThan((await filters.boundingBox())!.y);
  await page.screenshot({ path: testInfo.outputPath("wrapped-toolbar.png") });
  await page.setViewportSize({ width: 320, height: 800 });
  for (const group of [sorter, filters]) {
    await group.evaluate((element) => {
      const button = element.querySelector("button")!;
      for (let index = 0; index < 5; index++) {
        element.append(button.cloneNode(true));
      }
    });
    const bounds = await group.boundingBox();
    expect(bounds!.height).toBeGreaterThan(30);
    expect(bounds!.width).toBeLessThanOrEqual(288);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

async function mockBundleList(page: Page) {
  const requests: URL[] = [];
  await page.route(/\/api\/bundles(?:\/manage)?(?:\?|$)/, async (route) => {
    requests.push(new URL(route.request().url()));
    await route.fulfill({
      json: {
        bundles: Array.from({ length: 120 }, (_, index) => ({
          ...bundle,
          id: `collection-${index}`,
          title: `Collection ${index}`,
          status: "released",
          songs: [songs[0]],
        })),
        nextCursor: null,
      },
    });
  });
  return requests;
}

test("keeps the direction button and compact field labels while describing the selected order", async ({
  page,
}) => {
  const requests = await mockBundleList(page);
  await page.goto("/e2e/browser/bundle-filters.html");
  const direction = page.getByRole("button", { name: "Toggle sort order", exact: true });
  const sorter = page.getByRole("combobox", { name: "Sort by", exact: true });
  await expect(sorter.locator('[data-slot="select-value"]')).toHaveText("Last updated");
  await expect(direction).toHaveAttribute("title", "Recently updated");
  await direction.click();
  await expect(direction).toHaveAttribute("title", "Least recently updated");
  await expect.poll(() => requests.at(-1)?.searchParams.get("order")).toBe("asc");

  await sorter.click();
  await expect(page.getByRole("option")).toHaveCount(5);
  await page.getByRole("option", { name: "Downloads", exact: true }).click();
  await expect(sorter.locator('[data-slot="select-value"]')).toHaveText("Downloads");
  await expect(direction).toHaveAccessibleDescription("Least downloaded");
  await direction.click();
  await expect(direction).toHaveAttribute("title", "Most downloaded");
  await expect.poll(() => requests.at(-1)?.searchParams.get("sort")).toBe("downloads");
  await expect.poll(() => requests.at(-1)?.searchParams.get("order")).toBe("desc");
});

test("many levels stay compact and selectable on a short viewport", async ({ page }) => {
  const requests = await mockBundleList(page);
  const numberedLevels = [
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "7+",
    "8",
    "8+",
    "9",
    "9+",
    "10",
    "10+",
    "11",
    "11+",
    "12",
    "12+",
    "13",
    "13+",
    "14",
    "14+",
    "15",
    "15+",
    "16",
  ];
  const levels = [...numberedLevels, "other"];
  const params = new URLSearchParams({
    diff: JSON.stringify([3]),
    level: JSON.stringify(levels),
    tag: JSON.stringify(["remix"]),
  });
  await page.setViewportSize({ width: 320, height: 340 });
  await page.goto(`/e2e/browser/bundle-filters.html?${params}`);
  await expect(page.getByRole("button", { name: /^Remove \d+ filter$/ })).toHaveCount(4);
  const more = page.getByRole("button", { name: "Show more selected levels (22)", exact: true });
  await expect(more).toHaveText("+22");
  await more.press("Enter");

  const popup = page.getByRole("dialog", { name: "Level", exact: true });
  await expect(popup.getByRole("button", { pressed: true })).toHaveCount(26);
  await expect(popup.getByRole("button", { name: "Clear levels", exact: true })).toHaveCount(0);
  await expect(popup).toHaveCSS("opacity", "1");
  await expect
    .poll(() => popup.evaluate((element) => element.scrollHeight > element.clientHeight))
    .toBe(true);
  const bounds = (await popup.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(340);
  await expect.poll(() => requests.at(-1)?.searchParams.getAll("level")).toEqual(levels);

  const lastLevel = popup.getByRole("button", { name: "Other", exact: true });
  await lastLevel.click();
  await expect(lastLevel).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(() => requests.at(-1)?.searchParams.getAll("level"))
    .toEqual(levels.slice(0, -1));
  await page.keyboard.press("Escape");
  await expect(popup).toBeHidden();
  await expect(page.getByRole("button", { name: "Show more selected levels (21)" })).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Remove MASTER filter", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove remix filter", exact: true }),
  ).toBeVisible();
});

test("WORLD’S END replaces ordinary difficulties and clears levels until deselected", async ({
  page,
}) => {
  const requests = await mockBundleList(page);
  const params = new URLSearchParams({
    diff: JSON.stringify([3, 5]),
    level: JSON.stringify(["13+", "other"]),
    tag: JSON.stringify(["remix"]),
  });
  await page.goto(`/e2e/browser/bundle-filters.html?${params}`);
  const level = page.getByRole("button", { name: "Level", exact: true });
  const difficulty = page.getByRole("button", { name: "Difficulty", exact: true });
  const worldsEnd = page.getByRole("button", { name: "WORLD’S END", exact: true });
  const master = page.getByRole("button", { name: "MASTER", exact: true });
  await difficulty.click();
  await worldsEnd.press("Space");
  await expect(worldsEnd).toHaveAttribute("aria-pressed", "true");
  await expect(master).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await expect(level).toBeDisabled();
  await expect.poll(() => requests.at(-1)?.searchParams.getAll("diff")).toEqual(["4"]);
  expect(requests.at(-1)?.searchParams.has("level")).toBe(false);
  expect(requests.at(-1)?.searchParams.getAll("tag")).toEqual(["remix"]);
  expect(new URL(page.url()).searchParams.has("level")).toBe(false);
  await difficulty.click();
  await master.click();
  await expect(worldsEnd).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await expect(level).toBeEnabled();
  await expect.poll(() => requests.at(-1)?.searchParams.getAll("diff")).toEqual(["3"]);
  expect(requests.at(-1)?.searchParams.has("level")).toBe(false);
});

test("legacy WORLD’S END levels become a single removable difficulty", async ({ page }) => {
  const requests = await mockBundleList(page);
  const params = new URLSearchParams({
    diff: JSON.stringify([3, 5]),
    level: JSON.stringify(["13+", "worlds-end"]),
  });
  await page.goto(`/e2e/browser/bundle-filters.html?${params}`);
  const level = page.getByRole("button", { name: "Level", exact: true });
  await expect(level).toBeDisabled();
  await expect.poll(() => requests.at(-1)?.searchParams.getAll("diff")).toEqual(["4"]);
  expect(requests.at(-1)?.searchParams.has("level")).toBe(false);
  await expect.poll(() => new URL(page.url()).searchParams.get("diff")).toBe("[4]");
  expect(new URL(page.url()).searchParams.has("level")).toBe(false);
  await page.getByRole("button", { name: "Remove WORLD’S END filter", exact: true }).click();
  await expect(level).toBeEnabled();
  await expect.poll(() => requests.at(-1)?.searchParams.has("diff")).toBe(false);
  expect(requests.at(-1)?.searchParams.has("level")).toBe(false);
});

test("URL state survives refresh and clears without adding typing history", async ({ page }) => {
  const requests = await mockBundleList(page);
  const params = new URLSearchParams({
    q: "123",
    sort: "title",
    order: "asc",
    diff: JSON.stringify([3, 5]),
    level: JSON.stringify(["13+", "other"]),
    tag: JSON.stringify(["remix"]),
  });
  await page.goto(`/e2e/browser/bundle-filters.html?${params}`);
  const search = page.getByRole("textbox", { name: "Search…" });
  await expect(search).toHaveValue("123");
  await expect(page.locator('[data-slot="select-value"]')).toHaveText("Title");
  await expect(
    page.getByRole("button", { name: "Remove MASTER filter", exact: true }),
  ).toBeVisible();
  await expect.poll(() => requests.at(-1)?.searchParams.getAll("diff")).toEqual(["3", "5"]);
  await expect.poll(() => requests.at(-1)?.searchParams.getAll("level")).toEqual(["13+", "other"]);
  await expect.poll(() => requests.at(-1)?.searchParams.getAll("tag")).toEqual(["remix"]);
  const historyLength = await page.evaluate(() => history.length);

  await search.fill("new search");
  await page.getByRole("button", { name: "Toggle sort order", exact: true }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("new search");
  await expect.poll(() => new URL(page.url()).searchParams.get("order")).toBe("desc");
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
  const sharedUrl = page.url();
  await page.reload();
  await expect(search).toHaveValue("new search");
  await expect(
    page.getByRole("button", { name: "Toggle sort order", exact: true }),
  ).toHaveAttribute("title", "Title: Z–A");
  await expect(
    page.getByRole("button", { name: "Remove remix filter", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Other filter", exact: true })).toHaveText(
    "Other",
  );
  await expect(page.getByRole("button", { name: "Remove 13+ filter", exact: true })).toHaveText(
    "13+",
  );
  expect(page.url()).toBe(sharedUrl);

  await page.getByRole("button", { name: "Remove Other filter", exact: true }).click();
  await expect.poll(() => requests.at(-1)?.searchParams.getAll("level")).toEqual(["13+"]);
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect.poll(() => new URL(page.url()).searchParams.has("q")).toBe(false);
  await expect.poll(() => new URL(page.url()).searchParams.has("diff")).toBe(false);
  await expect.poll(() => new URL(page.url()).searchParams.has("level")).toBe(false);
  await expect.poll(() => new URL(page.url()).searchParams.has("tag")).toBe(false);
  await page.reload();
  await expect(search).toHaveValue("");
  await expect(page.getByRole("button", { name: /^Remove .* filter$/ })).toHaveCount(0);
});

for (const returnMethod of ["page", "browser"] as const) {
  test(`${returnMethod} back restores the filtered URL and virtualized scroll position`, async ({
    page,
  }, testInfo) => {
    await mockBundleList(page);
    await page.goto("/e2e/browser/bundle-filters.html?q=collection&sort=downloads&order=asc");
    await expect(page.getByRole("heading", { name: "Collection 0", exact: true })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 1600));
    const card = page.getByRole("link", {
      name: testInfo.project.use.isMobile ? "Collection 8" : "Collection 18",
      exact: true,
    });
    await expect(card).toBeInViewport();
    const scrollY = await page.evaluate(() => window.scrollY);
    expect(scrollY).toBeGreaterThan(500);
    const listUrl = page.url();
    await card.click();
    await expect(page.getByRole("button", { name: "Back", exact: true })).toBeVisible();

    if (returnMethod === "page") {
      await page.getByRole("button", { name: "Back", exact: true }).click();
    } else {
      await page.goBack();
    }

    await expect(page).toHaveURL(listUrl);
    await expect(page.getByRole("textbox", { name: "Search…" })).toHaveValue("collection");
    await expect(page.locator('[data-slot="select-value"]')).toHaveText("Downloads");
    await expect
      .poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - scrollY))
      .toBeLessThan(3);
  });
}

test("the collaborators popup shields the card's beatmap preview from hover", async ({
  page,
}, info) => {
  test.skip(Boolean(info.project.use.isMobile), "The beatmap preview needs a mouse pointer.");
  const collaborators = Array.from({ length: 9 }, (_, index) => ({
    id: `collaborator-${index + 1}`,
    name: `Collaborator ${index + 1}`,
  }));
  await page.route(/\/api\/bundles(?:\?|$)/, (route) =>
    route.fulfill({ json: { bundles: [{ ...bundle, collaborators, songs }], nextCursor: null } }),
  );

  await page.goto("/e2e/browser/bundle-filters.html");
  const card = page.getByRole("group").filter({
    has: page.getByRole("link", { name: bundle.title!, exact: true }),
  });
  const beatmaps = card.locator('[data-slot="bundle-card-beatmaps"]');
  const trigger = card.getByRole("button", { name: "+9 Collaborators" });
  await trigger.click();

  const popup = page.getByRole("dialog", { name: "Collaborators" });
  await expect(popup).toBeVisible();
  const bounds = (await card.boundingBox())!;
  const previewTrigger = { x: bounds.x + 12, y: bounds.y + bounds.height - 8 };
  await page.mouse.move(previewTrigger.x, previewTrigger.y);
  await expect(beatmaps).not.toHaveAttribute("inert");

  const collaborator = popup.getByRole("link", { name: "Collaborator 4", exact: true });
  await collaborator.hover({ position: { x: 12, y: 16 } });
  await expect(beatmaps).toHaveAttribute("inert", "");
  await expect(beatmaps).toHaveCSS("opacity", "0");
  await expect(collaborator).toHaveAttribute("href", "/users/collaborator-4");

  await page.keyboard.press("Escape");
  await expect(popup).toBeHidden();
  await page.mouse.move(previewTrigger.x, previewTrigger.y);
  await expect(beatmaps).not.toHaveAttribute("inert");
});

test("card scrollbar keeps dragging outside the popover and releases normally", async ({
  page,
}, info) => {
  test.skip(Boolean(info.project.use.isMobile), "Popover dragging needs a mouse pointer.");
  await page.route(/\/api\/bundles(?:\?|$)/, (route) =>
    route.fulfill({ json: { bundles: [{ ...bundle, songs }], nextCursor: null } }),
  );
  await page.goto("/e2e/browser/bundle-filters.html");
  const card = page.getByRole("group").filter({
    has: page.getByRole("link", { name: bundle.title!, exact: true }),
  });
  await expect(card).toBeVisible();
  const bounds = (await card.boundingBox())!;
  const trigger = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height - 8 };
  await page.mouse.move(trigger.x, trigger.y);

  const viewport = card.locator('[data-slot="scroll-area-viewport"]');
  const thumb = card.locator('[data-slot="scroll-area-thumb"]');
  const beatmaps = card.locator('[data-slot="bundle-card-beatmaps"]');
  await expect(thumb).toBeVisible();
  await expect(beatmaps).not.toHaveAttribute("inert");
  // Wait for the opening animation to expose the thumb to pointer hit testing.
  await thumb.hover();
  const trackBounds = (await card.locator('[data-slot="scroll-area"]').boundingBox())!;
  const thumbBounds = (await thumb.boundingBox())!;
  expect(trackBounds.x + trackBounds.width - thumbBounds.x - thumbBounds.width).toBeCloseTo(2);
  const start = {
    x: thumbBounds.x + thumbBounds.width / 2,
    y: thumbBounds.y + thumbBounds.height / 2,
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  try {
    await page.mouse.move(trigger.x, start.y + 15, { steps: 5 });
    await expect.poll(() => viewport.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    const insideScroll = await viewport.evaluate((element) => element.scrollTop);
    const outsideX = bounds.x + bounds.width + 24;
    await page.mouse.move(outsideX, start.y + 50, { steps: 8 });
    await expect
      .poll(() => viewport.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(insideScroll);
    await expect(beatmaps).not.toHaveAttribute("inert");
    const outsideScroll = await viewport.evaluate((element) => element.scrollTop);
    await page.mouse.move(outsideX, start.y + 30, { steps: 5 });
    await expect
      .poll(() => viewport.evaluate((element) => element.scrollTop))
      .toBeLessThan(outsideScroll);
  } finally {
    await page.mouse.up();
  }
  const finalScroll = await viewport.evaluate((element) => element.scrollTop);
  await expect(beatmaps).toHaveAttribute("inert", "");
  await page.mouse.move(trigger.x, trigger.y);
  await expect(beatmaps).not.toHaveAttribute("inert");
  expect(await viewport.evaluate((element) => element.scrollTop)).toBeCloseTo(finalScroll);
});

test("updates a card when the same bundle ID returns new metadata", async ({ page }) => {
  await page.route(/\/api\/bundles(?:\?|$)/, (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    const title = query ? "Updated collection" : bundle.title;
    return route.fulfill({
      json: { bundles: [{ ...bundle, title, songs: [songs[0]] }], nextCursor: null },
    });
  });
  await page.goto("/e2e/browser/bundle-filters.html");
  const card = page.getByRole("group").filter({
    has: page.getByRole("link", { name: bundle.title!, exact: true }),
  });
  await expect(card.locator("a").filter({ hasText: bundle.uploadedBy.name })).toHaveCount(1);

  await page.getByRole("textbox", { name: "Search…" }).fill("Updated");
  await expect(
    page.getByRole("heading", { name: "Updated collection", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: bundle.title!, exact: true })).toHaveCount(0);
});

test("back to top is inert when hidden and returns keyboard focus to the main content", async ({
  page,
}) => {
  await mockBundleList(page);
  await page.goto("/e2e/browser/bundle-filters.html");
  await expect(page.getByRole("heading", { name: "Collection 0", exact: true })).toBeVisible();
  const backToTop = page.locator('button[aria-label="Back to top"]');
  await expect(backToTop).toHaveAttribute("inert", "");

  await page.evaluate(() => window.scrollTo(0, 700));
  await expect(backToTop).not.toHaveAttribute("inert");
  await backToTop.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(backToTop).toHaveAttribute("inert", "");
});

test("draft links retain their scope and describe creation order", async ({ page }) => {
  const requests = await mockBundleList(page);
  await page.goto("/e2e/browser/bundle-filters.html?mode=draft&q=draft&order=asc");
  const direction = page.getByRole("button", { name: "Toggle sort order", exact: true });
  await expect(page.getByRole("combobox", { name: "Sort by" })).toBeDisabled();
  await expect(page.locator('[data-slot="select-value"]')).toHaveText("Date created");
  await expect(direction).toHaveAttribute("title", "Oldest drafts");
  await direction.click();
  await expect(direction).toHaveAttribute("title", "Newest drafts");
  await expect.poll(() => requests.at(-1)?.pathname).toBe("/api/bundles/manage");
  await expect.poll(() => requests.at(-1)?.searchParams.get("draftsOnly")).toBe("true");
  expect(new URL(page.url()).searchParams.get("mode")).toBe("draft");
  await page.reload();
  await expect(direction).toHaveAttribute("title", "Newest drafts");
});
