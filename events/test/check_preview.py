"""Optional local smoke test. Start npm run preview first, then run with Python Playwright."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base = 'http://127.0.0.1:' + os.environ.get('PORT', '4174')
screens = Path(os.environ['EVENTS_SCREENSHOTS']) if os.environ.get('EVENTS_SCREENSHOTS') else None

def capture(page, name):
    page.evaluate('document.fonts.ready')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), name
    if screens:
        page.screenshot(path=str(screens / (name + '.png')))

with sync_playwright() as browser_api:
    browser = getattr(browser_api,os.environ.get('BROWSER','chromium')).launch()
    for width in (1600, 1280, 769, 704, 390, 320):
        page = browser.new_page(viewport=dict(width=width,height=880),locale='zh-TW',timezone_id='America/Los_Angeles')
        page.set_default_timeout(4500)
        errors = []
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(base + '/')
        cards = page.locator('.listing:visible')
        assert cards.count() == 6
        assert page.locator('#view-map').is_visible()
        assert page.locator('#view-map img').evaluate('icon=>icon.naturalWidth===16 && icon.naturalHeight===23')
        assert page.locator('#filters').evaluate('el=>getComputedStyle(el).borderRadius') == '0px'
        assert page.locator('#filters').evaluate("""el => {
            const header = document.querySelector('.masthead').getBoundingClientRect()
            const box = el.getBoundingClientRect()
            const paper = getComputedStyle(document.documentElement).backgroundColor
            const poster = document.querySelector('.poster')
            const info = document.querySelector('.when')
            const topGap = info.getBoundingClientRect().top - poster.getBoundingClientRect().bottom
            return box.left === header.left && box.right === header.right &&
                getComputedStyle(el).backgroundColor === paper && getComputedStyle(el).borderTopWidth === '1px' &&
                getComputedStyle(poster).backgroundColor === paper && getComputedStyle(info).borderTopWidth === '1px' &&
                topGap > 0 && Math.abs(topGap - parseFloat(getComputedStyle(info).paddingTop)) < 1
        }"""), width
        poster = cards.first.locator('.poster')
        initial = poster.bounding_box()
        poster.hover()
        page.wait_for_function("""width => document.querySelector('.poster').getBoundingClientRect().width > width""",
                               arg=initial['width'] * 1.02)
        assert poster.locator('img').evaluate("img=>getComputedStyle(img).transform==='none'")
        page.mouse.move(0, 0)
        assert not page.locator('[aria-pressed=true]').count()
        assert page.locator('#filters').evaluate('el=>el.scrollWidth<=el.clientWidth')
        assert not page.locator('#map-dialog').is_visible()
        page.click('#view-map')
        assert page.locator('#map-dialog').is_visible()
        assert page.locator('#map-dialog img').evaluate('img=>img.complete && img.naturalWidth>0')
        page.keyboard.press('Escape')
        assert not page.locator('#map-dialog').is_visible()
        capture(page,'events'+str(width))
        page.click('[data-days="7"]')
        assert cards.count()==3
        page.click('[data-days="30"]')
        assert cards.count()==6
        page.click('.reset')
        assert not page.locator('[aria-pressed=true]').count()
        page.click('#langToggle')
        assert page.locator('html').get_attribute('lang') == 'en'
        capture(page,'en'+str(width))
        day = cards.first.get_attribute('data-day')
        last = cards.nth(1).get_attribute('data-day')
        def pick(date):
            selector = '#days [data-day="'+date+'"]'
            if not page.locator(selector).count(): page.click('#next')
            page.click(selector)
        page.click('#custom')
        assert page.is_disabled('#done')
        pick(day)
        assert page.is_disabled('#done')
        pick(last)
        capture(page,'custom'+str(width))
        assert cards.count()==6
        page.click('#done')
        assert cards.count()==2
        page.click('#custom')
        pick(day)
        pick(day)
        page.click('#done')
        assert cards.count() == 1
        page.select_option('#city','taipei')
        page.wait_for_url('**/taipei/?date='+day)
        assert cards.count() == 1
        page.goto(base+'/taipei/?date=2041-05-14')
        assert page.is_visible('#empty')
        page.click('.reset')
        page.wait_for_url(base+'/')
        assert cards.count() == 6
        assert cards.first.locator('a').count() == 2
        cards.first.locator('.when').click()
        assert page.url == base+'/'
        cards.first.locator('.card-title').click()
        assert page.is_visible('.register') and page.locator('.gallery img').count() == 2
        assert page.locator('.gallery').evaluate("""gallery => {
            const stacked = getComputedStyle(document.querySelector('.detail')).flexDirection === 'column'
            const box = gallery.getBoundingClientRect()
            const last = gallery.lastElementChild.getBoundingClientRect()
            const divider = getComputedStyle(gallery, '::after')
            const space = document.querySelector('.intro-event').getBoundingClientRect().top - box.bottom
            return divider.borderBottomWidth === (stacked ? '1px' : '0px') &&
                (!stacked || (space > 0 && Math.abs(space / 2 + parseFloat(divider.bottom)) < 1)) &&
                Math.abs(last.left + last.right - box.left - box.right) < 1 &&
                getComputedStyle(gallery.querySelector('img')).backgroundColor ===
                    getComputedStyle(document.documentElement).backgroundColor
        }"""), width
        capture(page,'detail'+str(width))
        page.click('#langToggle')
        capture(page,'zhdetail'+str(width))
        assert page.goto(base+'/missing/').status == 404
        assert not errors, errors
        page.close()
    browser.close()
    print('Preview checks passed')
