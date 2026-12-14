"""Check author contacts in both static and personalized offline builds."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

from browser import ROOT, URL, download, pick, word_details


def check(page):
    about = page.locator('.about')
    author = 'Высоцкий Лев Ильич'
    assert author not in page.locator('.p-head').inner_text()
    assert page.locator('.p-head a').count() == 0
    assert about.inner_text().strip() == 'О проекте и обратная связь'
    about.locator('summary').click()
    for line in ['МИС Local', 'Бесплатный конструктор медицинских документов', 'Автор: '+author]:
        assert line in about.inner_text()
    links = about.get_by_role('link')
    assert links.evaluate_all('nodes => nodes.map(a => a.href)') == [
        'mailto:LVsurgeon@yandex.ru', 'https://t.me/LVplastics']
    for link in links.all():
        link.click(trial=True)
        box = link.bounding_box()
        assert box['height'] >= 44 and 0 <= box['x'] <= page.viewport_size['width'] - box['width']
    page.emulate_media(media='print')
    assert about.is_hidden()
    page.emulate_media(media='screen')
    about.locator('summary').click()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--chromium')
    with sync_playwright() as pw, TemporaryDirectory() as directory:
        browser = pw.chromium.launch(executable_path=parser.parse_args().chromium, args=['--no-sandbox'])
        page = browser.new_page(offline=True, viewport={'width': 375, 'height': 800})
        routes = {URL: ROOT/'index.html'}
        page.route('**/*', lambda r: r.fulfill(path=routes[r.request.url], content_type='text/html'))
        page.goto(URL)
        check(page)
        page.locator('#settingsBtn').click()
        page.get_by_role('button', name='Импорт и экспорт').click()
        routes[URL+'offline'] = download(page, page.get_by_role('button', name='Скачать мой конструктор'),
                                         Path(directory)/'offline.html')
        page.goto(URL+'offline')
        check(page)
        pick(page, 'blef_up', 'верхних век')
        xml, _ = word_details(download(page, page.locator('#docxBtn'), Path(directory)/'case.docx'))
        for value in ['Высоцкий Лев Ильич', 'LVsurgeon', 'LVplastics']:
            assert value not in page.locator('#docs').inner_text()
            assert value not in ''.join(xml.itertext())
        browser.close()
        print('Контакты проверены в основной и автономной сборках')
