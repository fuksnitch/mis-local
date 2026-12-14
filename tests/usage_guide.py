"""Check the guide in the static build and in a downloaded offline copy."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

from browser import ROOT, URL, download, pick


def check_guide(page):
    guide = page.get_by_role('dialog', name='Как пользоваться')
    button = page.get_by_role('button', name='Как пользоваться')
    assert not page.locator('dialog[open]').count()
    page.locator('#fio').fill('Учебный Пациент')
    pick(page, 'blef_up', 'верхних век')
    docs = page.locator('#docs').inner_html()
    for width in (320, 375, 1280):
        page.set_viewport_size({'width': width, 'height': 700})
        assert button.inner_text().strip() == ('?' if width < 400 else 'Как пользоваться')
        header = page.locator('.p-head')
        assert header.get_by_role('heading', name='История болезни').is_visible()
        assert header.get_by_role('button', name='Новый').is_visible()
        assert header.evaluate("""el => {
            const [title, guide, next] = ['h1', '#usageGuideBtn', '#newPatient']
                .map(s => el.querySelector(s).getBoundingClientRect());
            return title.left >= 0 && title.right <= guide.left && guide.right <= next.left
                && next.right <= Math.min(innerWidth, el.getBoundingClientRect().right);
        }""")
        button.click()
        assert guide.is_visible()
        assert guide.locator('h3').all_text_contents() == [
            'Пользоваться готовым конструктором', 'Собрать свой конструктор']
        assert guide.evaluate('el => el.scrollWidth <= el.clientWidth')
        guide.get_by_text('«Скачать мой конструктор»', exact=True).scroll_into_view_if_needed()
        if width == 375:
            page.keyboard.press('Escape')
        else:
            guide.get_by_role('button', name='Закрыть').click()
        assert guide.is_hidden() and button.evaluate('el => el === document.activeElement')
        assert page.locator('#fio').input_value() == 'Учебный Пациент'
        assert page.locator('#docs').inner_html() == docs


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--chromium')
    with sync_playwright() as pw, TemporaryDirectory() as tmp:
        browser = pw.chromium.launch(executable_path=parser.parse_args().chromium, args=['--no-sandbox'])
        page = browser.new_page(offline=True)
        page.set_default_timeout(5000)
        routes = {URL: ROOT/'index.html'}
        page.route('**/*', lambda r: r.fulfill(path=routes[r.request.url], content_type='text/html'))
        page.goto(URL)
        check_guide(page)
        page.get_by_role('button', name='Настройки').click()
        page.get_by_role('button', name='Импорт и экспорт').click()
        routes[URL+'offline'] = download(page, page.get_by_role('button', name='Скачать мой конструктор'),
                                         Path(tmp)/'portable.html')
        page.goto(URL+'offline')
        check_guide(page)
        browser.close()
        print('Инструкция проверена в обеих сборках на 320, 375 и 1280 px')
