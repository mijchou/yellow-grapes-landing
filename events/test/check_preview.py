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

def check_batches(page):
    # Expand the sample calendar before the deferred calendar script runs.
    # The first day has nine events, the first week ten and the full list twenty.
    page.add_init_script("""document.addEventListener('readystatechange', () => {
        const list = document.querySelector('#filters ~ .listings')
        if (!list || document.readyState !== 'interactive') return
        const cards = Array.from(list.children)
        const expanded = Array.from({length:20}, (_, i) => {
            const card = cards[i < 9 ? 0 : i === 9 ? 1 : cards.length - 1].cloneNode(true)
            const title = card.querySelector('h3')
            title.id = 'sample-' + i
            card.querySelector('.poster').setAttribute('aria-labelledby', title.id)
            return card
        })
        list.replaceChildren(...expanded)
    })""")
    def check_count(visible, total):
        page.wait_for_function('n => document.querySelectorAll(".listing:not([hidden])").length === n', arg=visible)
        assert page.locator('.listing:visible').count() == visible
        assert page.inner_text('#count') == str(total)

    def scroll():
        page.evaluate("window.scrollTo({top:document.body.scrollHeight, behavior:'instant'})")

    page.goto(base + '/')
    check_count(9, 20)
    scroll()
    check_count(18, 20)
    # Open the second batch before reaching the next scroll threshold.
    page.locator('.card-title').nth(10).click()
    page.wait_for_selector('.detail')
    page.go_back()
    check_count(18, 20)
    page.wait_for_function("scrollY > 0")
    scroll()
    check_count(20, 20)
    assert page.locator('.listing:visible h3').evaluate_all('rows => rows.map(r => r.id)') == [
        'sample-' + str(i) for i in range(20)]
    scroll()
    page.wait_for_function("document.querySelector('.site-footer').getBoundingClientRect().top < innerHeight")
    page.click('[data-days="7"]')
    check_count(9, 10)
    scroll()
    check_count(10, 10)
    page.click('.reset')
    check_count(9, 20)
    day = page.locator('.listing').first.get_attribute('data-day')
    page.goto(base + '/?date=' + day)
    check_count(9, 9)
    last = page.locator('.listing').last.get_attribute('data-day')
    page.goto(base + '/?date=' + last)
    check_count(9, 10)
    assert page.locator('.listing:visible h3').first.get_attribute('id') == 'sample-10'
    page.goto(base + '/taipei/')
    check_count(9, 20)
    scroll()
    check_count(18, 20)
    page.evaluate("""() => {
        document.querySelector('.listing').dataset.end = '0'
        document.dispatchEvent(new Event('visibilitychange'))
    }""")
    check_count(18, 19)
    assert page.locator('.listing:visible h3').first.get_attribute('id') == 'sample-1'
    # If nine cards and the footer all fit, the next group must still be reachable.
    page.set_viewport_size(dict(width=1600, height=2600))
    page.goto(base + '/')
    check_count(18, 20)
    assert page.evaluate("document.documentElement.scrollHeight > innerHeight")

def check_filters(page):
    page.evaluate('document.fonts.ready')
    assert page.locator('#filters').evaluate("""form => {
        const header = document.querySelector('.masthead').getBoundingClientRect()
        const links = document.querySelector('.header-links')
        const nav = links.getBoundingClientRect()
        const city = form.querySelector('#city').getBoundingClientRect()
        const label = getComputedStyle(form.querySelector('.city-filter'))
        const controls = [...form.querySelectorAll('#city, .date-options button')]
        const gap = city.top - header.bottom
        const mobile = !matchMedia('(min-width: 44rem)').matches
        const dates = form.querySelector('.date-options').getBoundingClientRect()
        return getComputedStyle(form).borderTopWidth === '0px' && form.scrollWidth <= form.clientWidth &&
            links.children.length === 3 && [...links.children].every(link => {
                const label = [...link.children].find(span => span.offsetHeight)
                return label && getComputedStyle(label).fontSize === getComputedStyle(links).fontSize &&
                    label.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(label).lineHeight))
            }) &&
            form.getBoundingClientRect().left === header.left && form.getBoundingClientRect().right === header.right &&
            (dates.top === city.top || Math.abs(dates.left - city.left) < 1) &&
            getComputedStyle(document.querySelector('.masthead')).borderBottomWidth === '0px' &&
            getComputedStyle(links).borderTopWidth === (mobile ? '1px' : '0px') &&
            gap > 0 && (mobile ? getComputedStyle(links).justifyContent === 'flex-end' &&
                Math.abs(links.lastElementChild.getBoundingClientRect().right - header.right) < 1 :
                Math.abs(header.bottom - nav.bottom - gap) < 1) &&
            label.fontWeight === '600' && getComputedStyle(form.querySelector('#date-label')).fontWeight === '600' &&
            controls.every(el => {
                const style = getComputedStyle(el)
                return style.borderTopWidth === '1px' && style.fontWeight === '400' &&
                    parseFloat(style.fontSize) < parseFloat(label.fontSize) && el.offsetHeight >= 44
            })
    }"""), page.viewport_size

def check_header(page):
    assert page.evaluate("""() => [document.documentElement, document.body, document.querySelector('.site-header')]
        .every(el => getComputedStyle(el).backgroundColor === 'rgb(248, 244, 231)')""")
    links = page.locator('.header-links a')
    for preference in ('reduce', 'no-preference'):
        page.emulate_media(reduced_motion=preference)
        assert links.evaluate_all("""links => links.length === 3 && links.every((link, i) => {
            const label = [...link.children].find(span => span.offsetHeight)
            return link.matches('[aria-current="page"]') === (i === 1) &&
                getComputedStyle(label).fontWeight === (i === 1 ? '700' : '400') &&
                getComputedStyle(link).textDecorationLine === 'none' &&
                getComputedStyle(label, '::after').content === 'none'
        })"""), preference

def check_city_links(page, touch):
    page.goto(base + '/')
    chip = page.locator('.city-links a[href="/taipei/"]')
    chip.scroll_into_view_if_needed()
    initial = chip.evaluate('link => getComputedStyle(link).backgroundColor')
    def check_highlight():
        page.wait_for_function("""([link, initial]) => {
            const style = getComputedStyle(link)
            return style.backgroundColor !== initial && style.textDecorationLine === 'none'
        }""", arg=[chip.element_handle(), initial])

    if touch:
        pointer = dict(pointerType='touch', pointerId=1, isPrimary=True)
        chip.dispatch_event('pointerdown', pointer)
        check_highlight()
        chip.dispatch_event('pointercancel', pointer)
        page.wait_for_function('([link, initial]) => getComputedStyle(link).backgroundColor === initial',
                               arg=[chip.element_handle(), initial])
        chip.tap()
    else:
        chip.hover()
        check_highlight()
        page.mouse.move(0, 0)
        page.emulate_media(reduced_motion='reduce')
        chip.focus()
        page.keyboard.press('Tab')
        page.keyboard.press('Shift+Tab')
        assert chip.evaluate('link => link.matches(":focus-visible")')
        check_highlight()
        page.keyboard.press('Enter')
    page.wait_for_url(base + '/taipei/')
    assert chip.evaluate("""link => link.getAttribute('aria-current') === 'page' &&
        getComputedStyle(link).textDecorationLine === 'none' &&
        getComputedStyle(link).borderColor !== getComputedStyle(link.previousElementSibling).borderColor""")

def check_gallery(page):
    def scroll_to(y):
        page.evaluate("y=>scrollTo({top:y,behavior:'instant'})", y)

    page.goto(base+'/')
    posters = page.locator('.listing .poster')
    single, empty, seven = [posters.nth(i).get_attribute('href') for i in (1,2,5)]
    page.goto(base+empty)
    assert page.is_visible('.detail.text-only') and not page.locator('#image-viewer').count()
    page.goto(base+single)
    gallery = page.locator('.gallery')
    page.evaluate('document.fonts.ready')
    scroll_to(120)
    pinned = gallery.bounding_box()
    assert pinned['y'] > page.locator('.site-header').bounding_box()['height']
    scroll_to(200)
    assert abs(gallery.bounding_box()['y'] - pinned['y']) < 2
    page.click('.gallery a')
    assert page.is_visible('#image-viewer') and not page.locator('#viewer-next, #viewer-prev').count()
    page.mouse.click(2,2)
    assert not page.is_visible('#image-viewer')

    page.goto(base+seven)
    links = gallery.locator('a')
    assert links.count() == 7
    page.evaluate('document.fonts.ready')
    page.wait_for_function("Array.from(document.querySelectorAll('.gallery img')).every(img=>img.naturalWidth)")
    page.wait_for_function("document.querySelector('.gallery').style.getPropertyValue('--gallery-height')")
    initial = gallery.bounding_box()
    assert initial['height'] > page.viewport_size['height']
    scroll_to(initial['y'] + initial['height'] - page.viewport_size['height'] + 100)
    pinned = gallery.bounding_box()
    assert abs(pinned['y'] + pinned['height'] - page.viewport_size['height'] + 16) < 2, pinned
    scroll_to(page.evaluate('scrollY')+150)
    assert abs(gallery.bounding_box()['y'] - pinned['y']) < 2
    capture(page,'pinned')
    position = page.evaluate('scrollY')
    links.nth(5).click()
    assert page.inner_text('#viewer-count') == '6 / 7'
    page.click('#viewer-next')
    assert page.inner_text('#viewer-count') == '7 / 7'
    page.click('#viewer-close')
    page.wait_for_function("document.activeElement === document.querySelectorAll('.gallery a')[5]")
    assert page.evaluate('scrollY') == position
    scroll_to(page.evaluate('document.body.scrollHeight'))
    assert gallery.evaluate("""el=>Math.abs(el.getBoundingClientRect().bottom -
        el.closest('.detail').getBoundingClientRect().bottom)<2""")
    scroll_to(0)
    assert abs(gallery.bounding_box()['y'] - initial['y']) < 2
    page.set_viewport_size(dict(width=390,height=760))
    assert gallery.evaluate("el=>getComputedStyle(el).position !== 'sticky'")
    links.nth(2).click()
    photo = page.locator('.viewer-photo')
    def swipe(start, end):
        for event, x in [('pointerdown',start), ('pointerup',end)]:
            photo.dispatch_event(event,dict(pointerType='touch',pointerId=1,isPrimary=True,clientX=x,clientY=180))
    swipe(300,80)
    assert page.inner_text('#viewer-count') == '4 / 7'
    swipe(80,300)
    assert page.inner_text('#viewer-count') == '3 / 7'
    page.click('#viewer-close')

with sync_playwright() as browser_api:
    browser = getattr(browser_api,os.environ.get('BROWSER','chromium')).launch()
    gallery_page = browser.new_page(viewport=dict(width=1280,height=720),locale='zh-TW')
    gallery_page.set_default_timeout(4500)
    check_gallery(gallery_page)
    gallery_page.close()
    for width in (390, 1280):
        touch = width == 390
        city_page = browser.new_page(viewport=dict(width=width, height=800), has_touch=touch)
        city_page.set_default_timeout(4500)
        check_city_links(city_page, touch)
        city_page.close()
        calendar = browser.new_page(viewport=dict(width=width, height=800), locale='zh-TW')
        calendar.set_default_timeout(5000)
        check_batches(calendar)
        calendar.close()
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
        check_header(page)
        check_filters(page)
        assert page.evaluate("""() => {
            const background = getComputedStyle(document.body)
            const poster = document.querySelector('.poster')
            const info = document.querySelector('.when')
            const topGap = info.getBoundingClientRect().top - poster.getBoundingClientRect().bottom
            return background.backgroundImage.includes('background-eventpage.svg') &&
                !background.backgroundAttachment.includes('fixed') &&
                getComputedStyle(poster).backgroundColor === 'rgba(0, 0, 0, 0)' &&
                getComputedStyle(poster.querySelector('img')).objectFit === 'contain' &&
                getComputedStyle(info).borderTopWidth === '1px' &&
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
        assert not page.locator('#map-dialog').is_visible()
        page.click('#view-map')
        assert page.locator('#map-dialog').is_visible()
        assert page.locator('#map-dialog img').evaluate('img=>img.complete && img.naturalWidth>0')
        page.keyboard.press('Escape')
        assert not page.locator('#map-dialog').is_visible()
        capture(page,'events'+str(width))
        page.click('[data-days="7"]')
        assert cards.count()==3
        check_filters(page)
        page.click('[data-days="30"]')
        assert cards.count()==6
        page.click('.reset')
        assert not page.locator('[aria-pressed=true]').count()
        page.click('#langToggle')
        assert page.locator('html').get_attribute('lang') == 'en'
        check_filters(page)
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
                getComputedStyle(gallery.querySelector('img')).backgroundColor === 'rgba(0, 0, 0, 0)'
        }"""), width
        capture(page,'detail'+str(width))
        viewer = page.locator('#image-viewer')
        images = page.locator('.gallery a')
        images.nth(1).click()
        assert viewer.is_visible() and page.inner_text('#viewer-count') == '2 / 2'
        active = page.locator('.viewer-photo img[aria-hidden=false]')
        assert active.evaluate('img=>img.src') == images.nth(1).evaluate('a=>a.href')
        page.wait_for_function("Array.from(document.querySelectorAll('.viewer-photo img')).every(img=>img.naturalWidth)")
        controls = page.locator('.viewer-bar').bounding_box()
        page.click('#viewer-prev')
        assert page.inner_text('#viewer-count') == '1 / 2'
        assert active.evaluate('img=>img.src') == images.first.evaluate('a=>a.href')
        assert page.locator('.viewer-bar').bounding_box() == controls
        page.keyboard.press('ArrowRight')
        assert page.inner_text('#viewer-count') == '2 / 2'
        capture(page,'viewer'+str(width))
        page.click('#viewer-zoom')
        assert page.locator('.viewer-photo').evaluate('el=>el.scrollHeight > el.clientHeight && el.scrollWidth > el.clientWidth')
        page.keyboard.press('ArrowLeft')
        assert page.get_attribute('#viewer-zoom','aria-pressed') == 'false'
        page.keyboard.press('Escape')
        assert not viewer.is_visible()
        page.wait_for_function("document.activeElement === document.querySelector('.gallery a:last-child')")
        page.click('#langToggle')
        capture(page,'zhdetail'+str(width))
        assert page.goto(base+'/missing/').status == 404
        assert not errors, errors
        page.close()
    browser.close()
    print('Preview checks passed')
