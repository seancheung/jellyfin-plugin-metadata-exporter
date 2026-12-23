const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const [url, id, server, series] = process.argv.slice(2);
const password = require('node:fs').readFileSync(0, 'utf8').trim();

(async () => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 1050 } });
    page.setDefaultTimeout(12000);
    page.on('pageerror', err => console.error('UI:', (err.stack || err.message).slice(0, 380)));
    try {
        await page.goto(url + '/web/index.html#!/login.html');
        await page.locator('input[type=password]:visible').first().waitFor({ timeout: 3500 })
            .catch(() => page.getByText('tester', { exact: true }).first().click());
        const username = page.locator('input[type=text]:visible').first();
        if (await username.count()) await username.fill('tester');
        const pwd = page.locator('input[type=password]:visible').first();
        await pwd.fill(password);
        await pwd.press('Enter');
        await page.waitForFunction(() => !!window.ApiClient?.accessToken());
        await page.waitForTimeout(1200);
        async function language(value) {
            // Let navigation and Jellyfin's pending view requests finish before a full reload.
            await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(500);
            await page.evaluate(locale => {
                localStorage.setItem(window.ApiClient.getCurrentUserId() + '-language', locale);
            }, value);
            await page.reload();
            await page.waitForFunction(locale => document.documentElement.lang.toLowerCase().startsWith(locale.slice(0, 2)), value);
            await page.waitForFunction(() => !!window.ApiClient?.accessToken());
        }
        await language('zh-cn');
        await page.goto(url + '/web/index.html#!/details?id=' + id + '&serverId=' + server);
        await page.locator('.btnMoreCommands:visible').first().click();
        await page.locator('[data-mde]').click();
        const dialog = page.locator('dialog.mde-dialog');
        await dialog.waitFor();
        await page.waitForTimeout(300);
        await page.screenshot({ path: '.test/dialog-zh.png' });
        assert.equal(await dialog.locator('[data-download]').innerText(), '下载 ZIP');
        await dialog.locator('[data-mode]').selectOption('none');
        await dialog.locator('.mde-art label').first().click();
        await dialog.locator('[data-download]').click();
        await dialog.locator('[data-notice]').filter({ hasText: '没有所选类型的图片' }).waitFor();
        await dialog.locator('[data-mode]').selectOption('full');
        await dialog.locator('.mde-art label').first().click();
        const download = page.waitForEvent('download');
        await page.locator('dialog [data-download]').click();
        assert.equal((await download).suggestedFilename(), 'Test Film (2026).zip');
        console.log('Details download OK');
        await page.locator('dialog [aria-label="关闭"]').click();
        await page.goto(url + '/web/index.html#!/configurationpage?name=MetadataExporter');
        await page.locator('.mde-root [data-list] label').first().waitFor();
        await page.locator('.mde-root [data-all]').click();
        assert.equal(await page.locator('.mde-root [data-all]').innerText(), '取消全选');
        await page.locator('.mde-root [data-all]').click();
        await page.locator('.mde-root [data-list] label').first().click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: '.test/dashboard-zh.png' });
        assert.ok(await page.locator('.mde-root [data-list] input').first().isChecked());
        const batch = page.waitForEvent('download');
        await page.locator('.mde-root [data-download]').click();
        assert.equal((await batch).suggestedFilename(), 'Test Film (2026).zip');
        console.log('Dashboard download OK');
        const search = page.locator('.mde-root input[type=search]');
        for (const [term, expected] of [['tt0000001', 1], ['tmdb:123', 1], ['tmdb:456', 0]]) {
            const loaded = page.waitForResponse(r => r.url().endsWith('/MetadataExporter/status'));
            await search.fill(term);
            await search.press('Enter');
            const result = await (await loaded).json();
            assert.equal(result.length, expected, 'ID search ' + term);
        }
        console.log('IMDb and TMDb search OK');
        await page.goto(url + '/web/index.html#!/details?id=' + series + '&serverId=' + server);
        await page.locator('.btnMoreCommands:visible').first().click();
        await page.locator('[data-mde]').click();
        const show = page.waitForEvent('download');
        await page.locator('dialog [data-download]').click();
        assert.equal((await show).suggestedFilename(), 'Test Series (2026).zip');
        console.log('Series details download OK');
        for (const locale of ['en-us', 'fr', 'zh-tw']) {
            await language(locale);
            if (locale === 'fr') await page.setViewportSize({ width: 390, height: 844 });
            const chinese = locale.startsWith('zh');
            await page.locator('.btnMoreCommands:visible').first().click();
            const button = page.locator('[data-mde]');
            assert.equal((await button.textContent()).trim(), chinese ? '导出元数据 ZIP' : 'Export metadata');
            await button.click();
            await dialog.waitFor();
            await page.waitForTimeout(300);
            await page.screenshot({ path: '.test/dialog-' + locale + '.png' });
            assert.equal(await dialog.locator('[data-download]').innerText(), chinese ? '下载 ZIP' : 'Download ZIP');
            assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
            await dialog.locator('.mde-header button').click();
            await page.goto(url + '/web/index.html#!/configurationpage?name=MetadataExporter');
            await page.locator('.mde-root [data-list] label').first().waitFor();
            await page.waitForTimeout(350);
            await page.screenshot({ path: '.test/dashboard-' + locale + '.png' });
            assert.equal(await page.locator('.mde-root [data-download]').innerText(), chinese ? '下载 ZIP' : 'Download ZIP');
            assert.ok(await page.locator('.mde-root').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
            console.log('Locale OK', locale);
            await page.goto(url + '/web/index.html#!/details?id=' + id + '&serverId=' + server);
            await page.locator('.btnMoreCommands:visible').first().waitFor();
        }
    } catch (e) {
        console.log('Effective language:', await page.locator('html').getAttribute('lang'));
        await page.screenshot({ path: '.test/error.png' });
        console.error(page.url().split('?')[0], (await page.locator('body').innerText()).slice(-390));
        throw e;
    } finally { await browser.close(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
