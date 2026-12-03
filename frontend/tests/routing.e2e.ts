import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';

const base = process.env.LABFLOW_BASE_URL ?? 'http://127.0.0.1:5181';
const projectId = '913789848436664352';

test('pathname routes support direct entry, reload, browser history and existing shared URLs', async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { userId: '1', name: 'Reader', email: 'reader@example.test' } });
    const project = { projectId, createdBy: '1', name: 'Routing project', description: '', visibility: 'PUBLIC' };
    if (path === '/api/v1/projects') return route.fulfill({ json: { items: [project], totalPages: 1, totalElements: 1 } });
    if (path === `/api/v1/projects/${projectId}`) return route.fulfill({ json: project });
    if (path.endsWith('/summaries')) return route.fulfill({ json: [] });
    return route.fulfill({ json: { items: [], totalPages: 1, totalElements: 0, projectTotal: 0, availableMetrics: [], counts: { COMPLETED: 0, RUNNING: 0, FAILED: 0 } } });
  });
  try {
    const overview = `/projects/${projectId}/overview`;
    const runs = `/projects/${projectId}/runs`;
    await page.goto(`${base}${overview}`);
    await page.getByRole('heading', { name: 'Routing project', exact: true }).waitFor();
    await page.getByRole('heading', { name: '아직 기록된 실험이 없습니다', exact: true }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Routing project', exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname, overview);
    await page.evaluate(() => Reflect.set(window, 'routingMarker', 'same-document'));
    const tabs = page.getByRole('navigation', { name: '프로젝트 화면' });
    const runsLink = tabs.getByRole('link', { name: /실험 기록/ });
    assert.equal(await runsLink.getAttribute('href'), runs);
    await runsLink.click();
    await page.waitForURL(`${base}${runs}`);
    await page.getByRole('heading', { name: '첫 실험을 준비하세요', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => Reflect.get(window, 'routingMarker')), 'same-document');
    await page.goBack();
    await page.waitForURL(`${base}${overview}`);
    await page.getByRole('heading', { name: '아직 기록된 실험이 없습니다', exact: true }).waitFor();
    await page.goForward();
    await page.waitForURL(`${base}${runs}`);
    await page.getByRole('heading', { name: '첫 실험을 준비하세요', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => Reflect.get(window, 'routingMarker')), 'same-document');

    await page.goto(`${base}/#${overview}?shared=1`);
    await page.waitForURL(`${base}${overview}?shared=1`);
    await page.getByRole('heading', { name: 'Routing project', exact: true }).waitFor();
    assert.equal(new URL(page.url()).hash, '');
    await page.goto(`${base}/#/login`);
    await page.waitForURL(`${base}/login`);
    await page.getByRole('heading', { name: '다시 만나 반가워요', exact: true }).waitFor();
    await page.getByLabel('이메일', { exact: true }).fill('kept@example.test');
    await page.getByRole('navigation', { name: '계정 메뉴' }).getByRole('link', { name: '회원가입', exact: true }).click();
    await page.waitForURL(`${base}/signup`);
    assert.equal(await page.getByLabel('이메일', { exact: true }).inputValue(), 'kept@example.test');
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
      const intercepted = await page.locator('.auth-tabs a[href="/login"]').evaluate((link, modifier) => {
        let intercepted = false;
        // Observe the React handler, then prevent the native action so this test does not open tabs.
        document.addEventListener('click', event => { intercepted = event.defaultPrevented; event.preventDefault(); }, { once: true });
        link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...modifier }));
        return intercepted;
      }, modifier);
      assert.equal(intercepted, false, 'Modified clicks keep the native browser action');
    }
    assert.equal(new URL(page.url()).pathname, '/signup');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
