import { test, expect, Page } from '@playwright/test';

/**
 * Deterministic country-data tests.
 *
 * These mock the World Bank API with Playwright's request interception so the
 * suite never depends on the live api.worldbank.org being up or fast. The app
 * itself is still served normally by the dev server (playwright.config webServer);
 * only the two World Bank endpoints the app calls are stubbed.
 *
 * Fixtures are trimmed to just the fields worldmap.component reads:
 *   country info  -> data[1][0].{ id, capitalCity, region.value, incomeLevel.value }
 *   population    -> data[1] = [ { countryiso3code, value, date }, ... ]
 */

const GERMANY_INFO = [
  { page: 1, pages: 1, per_page: 50, total: 1 },
  [{
    id: 'DEU', iso2Code: 'DE', name: 'Germany',
    region: { id: 'ECS', value: 'Europe & Central Asia' },
    incomeLevel: { id: 'HIC', value: 'High income' },
    capitalCity: 'Berlin',
  }],
];

const JAPAN_INFO = [
  { page: 1, pages: 1, per_page: 50, total: 1 },
  [{
    id: 'JPN', iso2Code: 'JP', name: 'Japan',
    region: { id: 'EAS', value: 'East Asia & Pacific' },
    incomeLevel: { id: 'HIC', value: 'High income' },
    capitalCity: 'Tokyo',
  }],
];

const GERMANY_POP = [
  { page: 1, pages: 1, per_page: 50, total: 64 },
  [{ countryiso3code: 'DEU', date: '2024', value: 83577140 }],
];

const JAPAN_POP = [
  { page: 1, pages: 1, per_page: 50, total: 64 },
  [{ countryiso3code: 'JPN', date: '2024', value: 123975371 }],
];

// All recent years null -> exercises the "No data available" fallback.
const POP_ALL_NULL = [
  { page: 1, pages: 1, per_page: 50, total: 64 },
  [
    { countryiso3code: 'DEU', date: '2024', value: null },
    { countryiso3code: 'DEU', date: '2023', value: null },
  ],
];

interface MockOptions {
  jpInfoStatus?: number; // force Japan's country-info call to fail (e.g. 500)
  dePop?: unknown;       // override Germany's population payload
}

async function mockWorldBank(page: Page, opts: MockOptions = {}): Promise<void> {
  await page.route('**/api.worldbank.org/**', async (route) => {
    const url = route.request().url();

    if (url.includes('/country/de/indicator/')) {
      return route.fulfill({ json: opts.dePop ?? GERMANY_POP });
    }
    if (url.includes('/country/jp/indicator/')) {
      return route.fulfill({ json: JAPAN_POP });
    }
    if (url.includes('/country/de?')) {
      return route.fulfill({ json: GERMANY_INFO });
    }
    if (url.includes('/country/jp?')) {
      if (opts.jpInfoStatus && opts.jpInfoStatus >= 400) {
        return route.fulfill({ status: opts.jpInfoStatus, body: 'error' });
      }
      return route.fulfill({ json: JAPAN_INFO });
    }
    return route.continue();
  });
}

test.describe('Country data panel (mocked World Bank API)', () => {
  test('hovering a country populates all six fields', async ({ page }) => {
    await mockWorldBank(page);
    await page.goto('/worldmap');

    const germany = page.locator('path#de');
    await expect(germany).toBeAttached({ timeout: 10_000 });
    await germany.hover();

    const panel = page.locator('app-countryinfo');
    await expect(panel).toContainText('Country Name: Germany');
    await expect(panel).toContainText('Capital: Berlin');
    await expect(panel).toContainText('Region: Europe & Central Asia');
    await expect(panel).toContainText('Income Level: High income');
    await expect(panel).toContainText('Additional Fact 1 (Country Code): DEU');
    await expect(panel).toContainText('Population (latest available): 83,577,140 (2024)');
  });

  test('hovering a second country fully replaces the first', async ({ page }) => {
    await mockWorldBank(page);
    await page.goto('/worldmap');

    const panel = page.locator('app-countryinfo');
    await page.locator('path#de').hover();
    await expect(panel).toContainText('Capital: Berlin');

    await page.locator('path#jp').hover();
    await expect(panel).toContainText('Country Name: Japan');
    await expect(panel).toContainText('Capital: Tokyo');
    await expect(panel).toContainText('Region: East Asia & Pacific');
    // None of Germany's data should linger.
    await expect(panel).not.toContainText('Berlin');
    await expect(panel).not.toContainText('Europe & Central Asia');
  });

  test('a failed country-info fetch never leaves the previous country on screen', async ({ page }) => {
    // Regression test for the stale-field bug: Germany loads fine, Japan's
    // country-info call fails. The panel must NOT keep showing Germany's
    // capital/region next to Japan's name.
    await mockWorldBank(page, { jpInfoStatus: 500 });
    await page.goto('/worldmap');

    const panel = page.locator('app-countryinfo');
    await page.locator('path#de').hover();
    await expect(panel).toContainText('Capital: Berlin');

    await page.locator('path#jp').hover();
    await expect(panel).toContainText('Country Name: Japan');
    await expect(panel).not.toContainText('Berlin');
    await expect(panel).not.toContainText('Europe & Central Asia');
  });

  test('null population records fall back to "No data available"', async ({ page }) => {
    await mockWorldBank(page, { dePop: POP_ALL_NULL });
    await page.goto('/worldmap');

    const panel = page.locator('app-countryinfo');
    await page.locator('path#de').hover();
    await expect(panel).toContainText('Country Name: Germany');
    await expect(panel).toContainText('Population (latest available): No data available');
  });
});
