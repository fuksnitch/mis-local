"""Offline Caprini RAM 2013 checks. Run with python -B tests/caprini.py --chromium /usr/bin/chromium."""
import argparse
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from browser import NS, ROOT, URL, download, pick, titles, word_details

TITLE = 'Оценка риска ВТЭО по шкале Каприни'
CARD = 'ТЕСТ-007 & 12'
ASSESSOR = 'Оценочная Анна Тестовна'


def test_boundaries(page):
    loc = page.locator
    loc('#secLabs > summary').click()
    loc('#capOpen').click()
    assert loc('#panel').is_hidden() and loc('#main').is_hidden()
    assert loc('#capFactors tbody tr').count() == 36
    assert loc('#capFactors table').evaluate_all('tables => tables.map(t => t.tBodies[0].rows.length)') == [
        12, 6, 3, 6, 4, 5]
    assert loc('#capPending').inner_text() == 'Без ответа: 36 из 36'

    def score(value):
        assert loc('#capTotal').inner_text() == 'Сумма баллов: '+str(value)

    def source(field, value):
        # Exercise the existing input event, including while the history is hidden.
        loc('#'+field).evaluate("""(input,value) => {
            input.value = value;
            input.dispatchEvent(new Event('input', {bubbles:true}));
        }""", value)

    score('—')
    loc('#cap-stroke').select_option('1')
    score(5)
    loc('#cap-stroke').select_option('')
    score('—')
    source('dob', '1950-04-12')
    source('dop', '2027-01-02')
    for year, before, after in [(1991, '—', 1), (2011, 1, 2), (2025, 2, 3)]:
        loc('#capDate').fill(f'{year}-04-11')
        score(before)
        loc('#capDate').fill(f'{year}-04-12')
        score(after)
    assert '75 лет' in loc('[data-factor="age75"]').inner_text()
    source('dob', '')
    source('height', '200')
    for kg, points in [('99.99', '—'), ('100', '—'), ('100.01', 1), ('160', 1), ('160.01', 2)]:
        source('weight', kg)
        score(points)
        shown = loc('#hBmi').text_content()
        assert shown == ('ИМТ 25,0' if float(kg) < 110 else 'ИМТ 40,0')
        assert shown in loc('[data-factor="bmi25"]').inner_text()
    source('height', '')
    score('—')
    source('tOpEnd', '10:46')
    assert 'Не подтверждены' in loc('#capTimeNote').inner_text()
    score('—')
    loc('#capTiming').select_option('plan')
    score(2)
    source('tOpEnd', '12:01')
    score(2)
    assert loc('#cap-long').input_value() == ''
    loc('#capTiming').select_option('actual')
    score(3)
    loc('#cap-joint').select_option('1')
    score(5)
    loc('[data-factor="joint"] input').fill('2')
    score(10)
    loc('#cap-joint').select_option('past')
    score(13)
    loc('#cap-joint').select_option('')
    for end, points in [('12:00', 2), ('10:44', 1), ('10:46', 2), ('10:45', '—')]:
        source('tOpEnd', end)
        score(points)
    assert 'Ровно 45' in loc('#capTimeNote').inner_text()
    loc('#cap-minor').select_option('1')
    score(1)
    loc('#cap-major').select_option('1')
    score(2)
    loc('#cap-major').select_option('')
    for start, end in [('10:00', ''), ('', '10:50'), ('10:00', '10:00'), ('11:00', '10:50')]:
        source('tOpStart', start)
        source('tOpEnd', end)
        assert 'вручную' in loc('#capTimeNote').inner_text()
        assert loc('#cap-major').is_enabled() and loc('#cap-minor').is_enabled()
        score('—')
    for key, weight in [('lung', 1), ('cancer', 2), ('vte', 3), ('thrombophilia', 3)]:
        loc('#cap-'+key).select_option('1')
        field = loc('[data-factor="'+key+'"] input')
        field.fill('2')
        score(weight*2)
        field.fill('1.5')
        score('—')
        loc('#cap-'+key).select_option('')
    loc('#capBack').click()
    loc('#newPatient').click()


def check_sheet(page, first, extra):
    with ZipFile(first) as old, ZipFile(extra) as new:
        assert old.namelist() == new.namelist()
        for name in old.namelist():
            if name == 'word/document.xml':
                before, section = old.read(name).split(b'<w:sectPr>')
                assert new.read(name).startswith(before)
                assert new.read(name).endswith(b'<w:sectPr>'+section)
            else:
                assert old.read(name) == new.read(name)

    root, _ = word_details(extra)
    body = root.find('w:body', NS)
    heading = next(i for i, node in enumerate(body) if ''.join(node.itertext()) == TITLE)
    start = heading - 4
    expected = ['Дата оценки: 12.04.2030', 'ФИО пациента: Тестовая Пример Антоновна',
                'Номер карты: '+CARD, 'ФИО врача: '+ASSESSOR, TITLE]
    assert [''.join(n.itertext()) for n in body[start:heading+1]] == expected
    assert body[start].find('w:pPr/w:pageBreakBefore', NS) is not None
    assert all(n.find('w:pPr/w:pageBreakBefore', NS) is None for n in body[start+1:heading+1])
    assert all(n.find('w:pPr/w:jc', NS) is None for n in body[start:heading])
    assert body[heading].find('w:pPr/w:jc', NS).get('{'+NS['w']+'}val') == 'center'
    table = body.find('w:tbl', NS)
    assert table.find('w:tr/w:trPr/w:tblHeader', NS) is not None
    cells = [[''.join(cell.itertext()) for cell in row.findall('w:tc', NS)]
             for row in table.findall('w:tr', NS)]
    preview = page.locator('.cap-sheet')
    lines = preview.locator(':scope > div').evaluate_all(
        'nodes=>nodes.slice(0,5).map(n=>[n.textContent,getComputedStyle(n).textAlign])')
    assert [line for line, _ in lines] == expected
    assert all(align in ('left', 'start') for _, align in lines[:4]) and lines[4][1] == 'center'
    assert preview.inner_text().count('Дата оценки:') == 1
    assert 'Хирург Учебный' not in preview.inner_text()
    assert cells == preview.locator('tr').evaluate_all('rows=>rows.map(r=>[...r.cells].map(c=>c.textContent))')
    assert [row[1] for row in cells[1:] if len(row) == 4] == ['1']*21+['2']*6+['3']*4+['5']*5
    assert ''.join(''.join(n.itertext()) for n in body[start:-1]) == preview.text_content()
    assert 'Дата оценки: 12.04.2030' in preview.inner_text()
    assert 'Caprini RAM 2013' in preview.inner_text()
    assert 'Сумма баллов: 5' in preview.inner_text()
    assert 'Каприни' not in page.locator('.sheet[data-page="discharge-1"]').first.inner_text()


def test_bundle(page, directory, routes):
    loc = page.locator
    loc('#fio').fill('Тестовая Пример Антоновна')
    loc('#card').fill(CARD)
    loc('#secTeam > summary').click()
    loc('#doctor').fill('Хирург Учебный')
    loc('#dob').fill('1969-04-12')
    pick(page, 'blef_up', 'верхних век')
    pick(page, 'temporal', 'височный лифтинг')
    loc('#secLabs').evaluate('el=>el.open=true')
    loc('#height').fill('170')
    loc('#weight').fill('73')
    loc('#secHosp > summary').click()
    loc('#dop').fill('2030-04-11')
    assert loc('#tOpEnd').input_value() == '' and 'авто' in loc('#hOpEnd').inner_text()
    loc('#capOpen').click()
    assert loc('#capTiming').input_value() == '' and loc('#cap-stroke').input_value() == ''
    loc('#capTiming').select_option('actual')
    assert 'Не заполнено' in loc('#capTimeNote').inner_text()
    assert loc('#cap-minor').is_enabled() and loc('#cap-major').is_enabled()
    loc('#capBack').click()
    loc('#tOpEnd').fill('11:15')
    loc('#scen [data-sc="night"]').click()
    original = titles(page)
    assert len(original) == 7
    markup = loc('.sheet').evaluate_all('nodes=>nodes.map(n=>n.outerHTML)')
    first = download(page, loc('#docxBtn'), directory/'original.docx')
    loc('#capOpen').click()
    assert loc('#capAssessor').input_value() == ''
    loc('#capAssessor').fill(ASSESSOR)
    loc('#capDate').fill('2030-04-12')
    assert '75 мин' in loc('#capTimeNote').inner_text()
    assert loc('#capTotal').inner_text() == 'Сумма баллов: 5'
    loc('#cap-veins').select_option('0')
    loc('#capBack').click()
    assert titles(page) == original
    assert loc('#fio').input_value() == 'Тестовая Пример Антоновна'
    assert loc('#weight').input_value() == '73' and loc('#tOpEnd').input_value() == '11:15'
    loc('#capOpen').click()
    assert loc('#cap-veins').input_value() == '0'
    loc('#capInclude').click()
    assert titles(page) == original+[TITLE]
    assert loc('.sheet').evaluate_all('ns=>ns.slice(0,-1).map(n=>n.outerHTML)') == markup
    extra = download(page, loc('#docxBtn'), directory/'included.docx')
    check_sheet(page, first, extra)
    frozen = loc('.cap-sheet').inner_html()
    loc('#weight').fill('60')
    loc('#capOpen').click()
    assert loc('#capTotal').inner_text() == 'Сумма баллов: 4'
    loc('#capBack').click()
    assert loc('.cap-sheet').inner_html() == frozen
    loc('#capOpen').click()
    loc('#capInclude').click()
    assert titles(page) == original+[TITLE] and 'Сумма баллов: 4' in loc('.cap-sheet').inner_text()

    loc('#settingsBtn').click()
    page.get_by_role('button', name='Импорт и экспорт').click()
    portable = download(page, page.get_by_role('button', name='Скачать мой конструктор'), directory/'portable.html')
    settings = download(page, page.get_by_role('button', name='Экспорт настроек JSON'), directory/'settings.json')
    for file in (portable, settings):
        assert ASSESSOR not in file.read_text()
        assert '2030-04-12' not in file.read_text()
        assert 'Тестовая Пример Антоновна' not in file.read_text()
    page.keyboard.press('Escape')
    loc('#capOpen').click()
    loc('#capRemove').click()
    assert titles(page) == original
    loc('#capOpen').click()
    loc('#capInclude').click()
    loc('#newPatient').click()
    assert titles(page) == []
    assert loc('#fio').input_value() == loc('#card').input_value() == ''
    loc('#fio').fill('Новый Пациент')
    loc('#capOpen').click()
    assert loc('#capAssessor').input_value() == ''
    loc('#capInclude').click()
    fresh, _ = word_details(download(page, loc('#docxBtn'), directory/'fresh.docx'))
    text = ''.join(fresh.itertext())
    assert 'ФИО пациента: Новый Пациент' in text and 'ФИО врача: —' in text and 'Номер карты: —' in text
    assert all(old not in text for old in (ASSESSOR, CARD, 'Тестовая Пример Антоновна', 'Хирург Учебный'))
    assert ASSESSOR not in page.evaluate('JSON.stringify(localStorage)')
    assert '2030-04-12' not in page.evaluate('JSON.stringify(localStorage)')

    routes[URL+'offline'] = portable
    page.goto(URL+'offline')
    page.set_viewport_size({'width': 375, 'height': 800})
    loc('#secLabs > summary').click()
    loc('#capOpen').click()
    assert loc('#capTotal').inner_text() == 'Сумма баллов: —'
    assert loc('#capTiming').input_value() == ''
    assert loc('#capPage').evaluate('el=>el.scrollWidth<=el.clientWidth')
    loc('#cap-stroke').select_option('1')
    loc('#capInclude').click()
    assert titles(page) == [TITLE]
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    offline, _ = word_details(download(page, loc('#docxBtn'), directory/'offline.docx'))
    assert 'Сумма баллов: 5' in ''.join(offline.itertext())


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--chromium')
    with sync_playwright() as pw, TemporaryDirectory() as tmp:
        browser = pw.chromium.launch(executable_path=parser.parse_args().chromium, args=['--no-sandbox'])
        page = browser.new_page(offline=True, viewport={'width': 1300, 'height': 850})
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        routes = {URL: ROOT/'index.html'}
        page.route('**/*', lambda r: r.fulfill(path=routes[r.request.url], content_type='text/html'))
        page.goto(URL)
        test_boundaries(page)
        test_bundle(page, Path(tmp), routes)
        assert not errors, errors
        browser.close()
        print('Caprini RAM 2013: границы, ручная оценка, комплект, DOCX, сброс и автономный HTML проверены')
