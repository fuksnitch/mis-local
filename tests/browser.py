"""Browser acceptance using test-only HTTP responses. No application requests reach the network."""
import argparse
import base64
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from xml.etree import ElementTree

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://mis-local.test/'
NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}


def download(page, name, target):
    with page.expect_download() as result:
        page.get_by_role('button', name=name, exact=True).click()
    result.value.save_as(target)
    return target


def open_section(page, name):
    summary = page.locator('summary').get_by_text(name, exact=True).first
    if not summary.locator('..').evaluate('(el) => el.open'):
        summary.click()


def select_operation(page, name):
    page.locator('#operation-search').fill(name)
    page.get_by_label(name, exact=True).check()


def word_matches_preview(page, path):
    strips = page.locator('.docbody p').all_inner_texts()
    with ZipFile(path) as docx:
        assert docx.testzip() is None
        body = ElementTree.fromstring(docx.read('word/document.xml'))
        paragraphs = body.findall('w:body/w:p', NS)
        texts = []
        for paragraph in paragraphs:
            if paragraph.find('.//w:drawing', NS) is not None:
                continue
            parts = []
            for item in paragraph.iter():
                if item.tag == '{' + NS['w'] + '}t':
                    parts.append(item.text or '')
                if item.tag == '{' + NS['w'] + '}br':
                    parts.append('\n')
            texts.append(''.join(parts))
        assert texts == strips, (texts, strips)
        assert len(body.findall('.//w:pageBreakBefore', NS)) == page.locator('.sheet').count() - 1
        return docx.namelist()


def run(browser, tmp):
    context = browser.new_context(accept_downloads=True)
    allowed = {URL: ROOT / 'index.html'}
    attempts = []

    def route(request):
        url = request.request.url
        attempts.append(url)
        if url in allowed:
            request.fulfill(path=allowed[url], content_type='text/html')
        else:
            request.abort()

    context.route('**/*', route)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    assert page.locator('.sheet').count() == 0
    assert page.get_by_role('button',name='Скачать Word').is_disabled()
    assert page.locator('summary').all_text_contents()[:2] == ['Пациент', 'Операции']
    assert page.get_by_text('Быстрый выбор',exact=True).count() == 0

    select_operation(page,'Блефаропластика верхних век')
    assert page.locator('.sheet').count() == 6
    page.locator('#fio').fill('Пациент Проверочный')
    page.locator('#doc-nav').get_by_role('button',name='Протокол операции').click()
    edit = page.locator('article[data-id="protocol"] p[data-key="blood-loss"]')
    edit.fill('Ручная запись')
    edit.press('End')
    edit.press('Enter')
    edit.press_sequentially('Вторая строка')
    page.locator('#fio').fill('Пациент Модельный')
    assert edit.inner_text() == 'Ручная запись\nВторая строка'
    assert 'Пациент Модельный' in page.locator('.docbody').first.inner_text()
    open_section(page,'Обследование')
    assert page.locator('#adm-vital-0').input_value() == '76'
    assert 'ЧСС: 76' not in page.locator('#sheets').inner_text()
    page.get_by_role('button',name='Применить показатели после сверки').click()
    assert 'ЧСС: 76' in page.locator('#sheets').inner_text()
    one_day = download(page,'Скачать Word',tmp/'day.docx')
    word_matches_preview(page,one_day)

    for operation in ['Блефаропластика нижних век (подресничный доступ)','Пинч','Лобно-височный лифтинг','Фейслифтинг с отслойкой SMAS']:
        page.locator('#operation-search').fill(operation)
        entry = page.locator('#catalog label.check',has_text=operation)
        entry.locator('input').first.check()
    queue = page.locator('.queue li')
    assert queue.count() == 5
    order = [item.split('\n')[0] for item in queue.all_inner_texts()]
    assert 'SMAS' in order[-1] and 'лобно-височный' in order[-2]
    queue.last.get_by_role('button',name='Вверх').click()
    assert 'SMAS' in queue.nth(3).inner_text()
    open_section(page,'Бригада')
    page.get_by_label('Добавить второго хирурга').check()
    page.locator('#sec-team').get_by_label('фейслифтинг с отслойкой SMAS',exact=True).check()
    assert 'SMAS' in queue.nth(3).inner_text()
    open_section(page,'Госпитализация')
    page.get_by_role('button',name='Наркоз + ночь',exact=True).click()
    page.get_by_label('Время выписки',exact=True).fill('17:45')
    page.get_by_role('button',name='Наркоз, 1 день',exact=True).click()
    page.get_by_role('button',name='Наркоз + ночь',exact=True).click()
    assert page.get_by_label('Время выписки',exact=True).input_value() == '17:45'
    page.get_by_label('Первичный приём (консультация)',exact=True).check()
    page.get_by_label('Консультация второго врача',exact=True).check()
    assert page.locator('article[data-id^="consult-"]').count() == 2
    assert page.locator('article[data-id^="stay-"]').count() == 2
    assert page.locator('[data-key="shared-dressing"]').count() == 1

    page.locator('#exam-mode').click()
    page.get_by_label('Тип осмотра').select_option('noshow')
    assert 'Неявка на осмотр' in page.locator('#sheets').inner_text()
    page.get_by_role('button',name='Следующий осмотр').click()
    assert page.locator('.sheet').count() == 2
    page.locator('#history-mode').click()
    assert edit.inner_text() == 'Ручная запись\nВторая строка'

    page.get_by_role('button',name='Настройки',exact=True).click()
    settings = page.locator('#settings')
    settings.get_by_label('Вставить строки из Word').fill('Учебный центр\nПроверочная шапка')
    settings.get_by_role('button',name='Добавить вставленные строки').click()
    settings.get_by_role('button',name='Вверх',exact=True).last.click()
    settings.get_by_label('ОГРН',exact=True).fill('0000000000000')
    logo = tmp/'logo.png'
    logo.write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR6sAAAAASUVORK5CYII='))
    settings.locator('input[type="file"]').set_input_files(logo)
    settings.get_by_alt_text('Логотип').wait_for()
    settings.get_by_role('button',name='Бригада',exact=True).click()
    assert settings.get_by_label('ФИО',exact=True).count() == 0
    settings.get_by_role('button',name='Добавить сотрудника').click()
    settings.get_by_label('ФИО',exact=True).fill('Хирург Вымышленный')
    settings.get_by_label('Должность',exact=True).fill('Пластический хирург')
    settings.get_by_label('Телефон',exact=True).fill('000-телефон')
    settings.get_by_role('button',name='Наборы назначений').click()
    settings.get_by_role('button',name='Добавить набор').click()
    settings.get_by_label('Название набора').fill('Учебный набор')
    settings.get_by_label('Тексты назначений, по одному на строку').fill('Схема А, доза А\nСхема А, доза Б')
    settings.locator('summary').get_by_text('Веки',exact=True).click()
    settings.get_by_label('Блефаропластика верхних век',exact=True).check()
    settings.get_by_role('button',name='Закрыть').click()
    open_section(page,'Бригада')
    page.locator('#sec-team').get_by_label('Из справочника').first.select_option(label='Хирург Вымышленный')
    open_section(page,'Назначения')
    page.get_by_role('button',name='Учебный набор · Блефаропластика верхних век').click()
    page.get_by_role('button',name='Учебный набор · Блефаропластика верхних век').click()
    for field, audience in zip(page.locator('#sec-rec').get_by_label('Экземпляр').all(),['both','history','patient','history']):
        field.select_option(audience)
    patient = page.locator('article[data-id="discharge-patient"]')
    history = page.locator('article[data-id="discharge-history"]')
    assert patient.get_by_text('Схема А, доза А',exact=True).count() == 1
    assert patient.get_by_text('Схема А, доза Б',exact=True).count() == 0
    assert history.get_by_text('Схема А, доза Б',exact=True).count() == 1
    assert page.get_by_text('Телефон врача: 000-телефон',exact=True).count() == 1
    assert patient.get_by_text('ОГРН: 0000000000000').count() == 1
    path = download(page,'Скачать Word',tmp/'night.docx')
    assert 'word/media/logo.png' in word_matches_preview(page,path)

    page.get_by_role('button',name='Настройки',exact=True).click()
    settings.get_by_role('button',name='Импорт и экспорт').click()
    profile_file = download(page,'Экспорт профиля (JSON)',tmp/'profile.json')
    standalone = download(page,'Скачать мой конструктор',tmp/'offline.html')
    for exported in [standalone,profile_file]:
        assert 'Пациент Модельный' not in exported.read_text()
        assert 'Ручная запись' not in exported.read_text()
    assert '000-телефон' not in standalone.read_text()
    assert '000-телефон' in profile_file.read_text()
    settings.get_by_role('button',name='Новый профиль').click()
    settings.get_by_role('button',name='Шапка',exact=True).click()
    assert settings.get_by_label('ОГРН').input_value() == ''
    settings.get_by_role('button',name='Импорт и экспорт').click()
    settings.locator('input[type="file"]').set_input_files(profile_file)
    settings.get_by_role('button',name='Шапка',exact=True).click()
    assert settings.get_by_label('ОГРН').input_value() == '0000000000000'
    page.reload()
    assert page.locator('#fio').input_value() == ''
    assert page.locator('.sheet').count() == 0

    offline = 'https://mis-local.test/offline.html'
    allowed[offline] = standalone
    before = len(attempts)
    context.set_offline(True)
    page.goto(offline)
    page.set_viewport_size({'width':360,'height':800})
    assert page.locator('#fio').input_value() == ''
    select_operation(page,'Блефаропластика верхних век')
    assert page.get_by_text('ОГРН: 0000000000000',exact=True).count() == 2
    assert page.locator('body').evaluate('(el) => el.scrollWidth <= window.innerWidth')
    assert page.get_by_role('link',name='Документы').is_visible()
    word_matches_preview(page,download(page,'Скачать Word',tmp/'offline.docx'))
    assert attempts[before:] == [offline],attempts
    assert not errors,errors
    print('Chromium: сценарии, документы, профили, мобильная ширина, DOCX и автономная сборка проверены')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--chromium', help='Путь к установленному Chromium')
    flags = parser.parse_args()
    with sync_playwright() as playwright, TemporaryDirectory() as directory:
        browser = playwright.chromium.launch(executable_path=flags.chromium,args=['--no-sandbox'])
        run(browser,Path(directory))
