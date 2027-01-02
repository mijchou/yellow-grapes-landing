"""Run against npm run preview:guides. Sharing and clipboard writes stay in the test page."""
import os
from playwright.sync_api import sync_playwright

base = 'http://127.0.0.1:' + os.environ.get('PORT', '4173')
with sync_playwright() as api:
    browser = getattr(api, os.environ.get('BROWSER', 'chromium')).launch()
    for width, height, native in [(390, 844, True), (1280, 860, False)]:
        page = browser.new_page(viewport=dict(width=width, height=height), locale='zh-TW',
                                has_touch=native)
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(base + '/')
        assert page.evaluate("""() => {
            const background = getComputedStyle(document.body)
            return background.backgroundImage.includes('background-guidepage.svg') &&
                !background.backgroundAttachment.includes('fixed')
        }""")
        card = page.locator('.guide-card').first
        assert card.locator('a').count() == 2
        for selector in ['.guide-tags span', '.guide-summary', '.guide-meta time']:
            card.locator(selector).first.click()
            assert page.url == base + '/'
        card.locator('.card-title').click()
        page.wait_for_url(base + '/taipei-wine-bars/')
        page.evaluate("""native => {
            Object.defineProperties(navigator, {
                clipboard: {value: {writeText: async url => window.copied = url}},
                canShare: {value: data => native && data.files[0].type === 'image/png'},
                share: {value: async data => {
                    window.shared = data.files[0].size
                    throw new DOMException('Cancelled', 'AbortError')
                }},
            })
            const draw = CanvasRenderingContext2D.prototype.fillText
            CanvasRenderingContext2D.prototype.fillText = function(...args) {
                window.labels.push(args[0])
                return draw.apply(this, args)
            }
        }""", native)
        for author in ['文　黃葡萄編輯室', 'By Yellow Grapes']:
            page.evaluate('window.labels = []')
            page.locator('[data-share]').click()
            image = page.locator('.share-preview img')
            image.wait_for(state='visible')
            image.evaluate('img => img.decode()')
            assert image.evaluate('img => img.naturalWidth === 1080 && img.naturalHeight === 1920')
            labels = page.evaluate('window.labels')
            assert author in labels and '2026.05' in labels
            assert not any('暮光酒室' in text for text in labels)
            if author.startswith('By'):
                assert any(text.endswith('…') for text in labels)
            page.locator('[data-copy]').click()
            assert page.evaluate('window.copied') == 'https://guides.grapes.com.tw/taipei-wine-bars/'
            share = page.locator('[data-send]')
            assert share.is_visible() == native
            if native:
                share.click()
                assert page.evaluate('window.shared') > 0
                assert page.locator('#guide-share').is_visible()
            with page.expect_download() as saved:
                page.locator('.share-files a').click()
            assert saved.value.suggested_filename == 'yellow-grapes-taipei-wine-bars.png'
            assert saved.value.failure() is None
            page.locator('[data-close]').click()
            page.locator('#langToggle').click()
            page.locator('.guide-intro [data-lang=en]').evaluate('el => el.textContent = "Long summary ".repeat(45)')
        assert not errors, errors
        page.close()
    browser.close()
    print('Guide preview checks passed')
