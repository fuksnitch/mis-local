"""Acceptance for the static build. All HTML responses are supplied by the test."""
import argparse
import base64
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://mis-local.test/'
NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
BLOOD_LOSS = 'Кровопотеря во время оперативного вмешательства (операции):'


def download(page, selector, path):
    with page.expect_download() as result:
        selector.click()
    result.value.save_as(path)
    return path


def protocol(page):
    return page.locator('.sheet[data-page="Протокол операции"] .docbody')


def pick(page, key, term):
    page.locator('#opFilter').fill(term)
    page.locator('.op-wrap[data-k="'+key+'"] label.op').click()


def titles(page):
    return page.locator('.sheet').evaluate_all('nodes => nodes.map(node => node.dataset.title)')


def word_details(path):
    with ZipFile(path) as docx:
        assert docx.testzip() is None
        root = ElementTree.fromstring(docx.read('word/document.xml'))
        return root, docx.namelist()


def word_sheets(path):
    root, _ = word_details(path)
    sheets = [[]]
    for paragraph in root.findall('w:body/w:p', NS):
        if paragraph.find('w:pPr/w:pageBreakBefore', NS) is not None:
            sheets.append([])
        sheets[-1].append(''.join(node.text or '' for node in paragraph.findall('.//w:t', NS)))
    return ['\n'.join(lines) for lines in sheets]


def assert_document(path, sheets):
    root, _ = word_details(path)
    paragraphs = root.findall('w:body/w:p', NS)
    assert len(root.findall('.//w:pageBreakBefore', NS)) == sheets - 1
    assert root.find('.//w:pgMar', NS).get('{'+NS['w']+'}left') == '1418'
    assert paragraphs[0].find('.//w:ind', NS).get('{'+NS['w']+'}left') == '-851'
    texts = []
    bold = []
    for paragraph in paragraphs:
        chunks = []
        for run in paragraph.findall('w:r', NS):
            text = ''.join(t.text or '' for t in run.findall('w:t', NS))
            chunks.append(text)
            if run.find('w:rPr/w:b', NS) is not None:
                bold.append(text)
        texts.append(''.join(chunks))
    for label in ['СВЕДЕНИЯ О ЛИСТКЕ НЕТРУДОСПОСОБНОСТИ', 'Степень риска',
                  'Период нахождения в стационаре', 'Форма оказания медицинской помощи',
                  'Исход госпитализации', 'подпись']:
        assert any(label in text for text in bold), label
    assert any('улучшение' in ''.join(p.itertext()) and p.find('.//w:u', NS) is not None for p in paragraphs)
    return texts


def test(browser, tmp):
    context = browser.new_context(accept_downloads=True)
    routes = {URL: ROOT / 'index.html'}
    attempts = []

    def route(request):
        url = request.request.url
        attempts.append(url)
        if url in routes:
            request.fulfill(path=routes[url], content_type='text/html')
        else:
            request.abort()

    context.route('**/*', route)
    page = context.new_page()
    page.set_default_timeout(4000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    assert page.locator('.sec-title:visible').all_text_contents() == [
        'Пациент','Операции','Госпитализация','Анамнез','Обследование','Назначения','Бригада']
    assert page.locator('#doctor, #assistant, #nurse').evaluate_all('(fields)=>fields.every(el=>!el.value)')
    assert page.get_by_text('Быстрый выбор', exact=True).count() == 0
    assert page.locator('.sheet').count() == 0
    page.locator('#fio').fill('Пациент Модельный')
    page.locator('#dob').fill('1990-02-10')
    pick(page,'blef_up','верхних век')
    case_one = titles(page)
    assert len(case_one) == 6
    assert case_one[:3] == ['Первичный осмотр','Предоперационный эпикриз','Протокол операции']
    assert 'Гемостаз' in protocol(page).inner_text()
    assert protocol(page).inner_text().count('трехкратной обработки') == 1
    assert page.locator('.clinic-logo').count() == 0
    assert 'частоты пульса): 76' in page.locator('.docbody').first.inner_text()
    assert page.locator('#bloodLoss').input_value() == 'минимальная'

    page.locator('#secLabs > summary').click()
    assert page.locator('#hrAdm').input_value() == '76'
    assert page.locator('#bpPost').input_value() == '100/60'
    assert page.locator('#bpDis').input_value() == '105/60'
    page.locator('#hrAdm').fill('')
    assert 'частоты пульса): 76' not in page.locator('.docbody').first.inner_text()
    page.locator('#hrAdm').fill('78')
    assert 'частоты пульса): 78' in page.locator('.docbody').first.inner_text()
    page.locator('#height').fill('170')
    page.locator('#weight').fill('60')
    assert 'ИМТ 20,8' in page.locator('#hBmi').inner_text()
    page.locator('#secHosp > summary').click()
    page.locator('#dop').fill('2030-02-20')
    page.locator('#tOpEnd').fill('11:15')
    page.locator('#tDisch').fill('17:45')
    page.locator('#scen [data-sc="night"]').click()
    assert page.locator('#tDisch').input_value() == '17:45'
    assert len(titles(page)) == 7
    assert 'вечер' in titles(page)[3] and 'утро' in titles(page)[4]
    assert page.locator('#secHosp textarea').count() == 0
    page.locator('#scen [data-sc="day"]').click()
    assert titles(page) == case_one
    assert BLOOD_LOSS + ' минимальная' in assert_document(download(page,page.locator('#docxBtn'),tmp/'day.docx'),6)

    for key,term in [('blef_trans','трансконъюнктив'),('pinch','пинч'),('temporal','височный лифтинг')]:
        pick(page,key,term)
    terms = [t.split('. ',1)[1] for t in page.locator('#selOps .t').all_text_contents()]
    assert re.search('верхних век.*[Тт]рансконъюнктив.*[Пп]инч.*[Вв]исочный', ' '.join(terms))
    page.locator('#selOps button[data-move="-1"]').last.click()
    page.locator('#secTeam > summary').click()
    page.locator('#doc2On').check()
    page.locator('#ops2List input[value="temporal"]').check()
    expect_order = r'верхних век.*трансконъюнктив.*височный.*пинч'
    assert re.search(expect_order,protocol(page).locator('p').filter(has_text='Наименование оперативного').inner_text(),re.I)
    assert protocol(page).inner_text().count('трехкратной обработки') == 1
    loss_row = protocol(page).locator('p').filter(has_text=BLOOD_LOSS)
    page.locator('#bloodLoss').fill('')
    assert loss_row.inner_text().strip() == BLOOD_LOSS
    reordered=download(page,page.locator('#docxBtn'),tmp/'reordered.docx')
    reordered_text = assert_document(reordered,6)
    assert any(re.search(expect_order,text,re.I) for text in reordered_text)
    assert [text.strip() for text in reordered_text if text.startswith(BLOOD_LOSS)] == [BLOOD_LOSS]
    custom_loss = '47  мл (учебная оценка)'
    page.locator('#bloodLoss').fill(custom_loss)
    assert loss_row.text_content() == BLOOD_LOSS + ' ' + custom_loss
    custom_word = download(page,page.locator('#docxBtn'),tmp/'custom-loss.docx')
    assert BLOOD_LOSS + ' ' + custom_loss in assert_document(custom_word,6)
    assert protocol(page).get_by_text('Z41.1',exact=False).first.inner_text().count('Z41.1') == 1
    for key in ['blef_up','blef_trans','pinch','temporal']:
        rows = protocol(page).locator(f'[data-edit-key^="stage-{key}-"]')
        assert rows.count() >= 2
        assert any('Гемостаз' in text or 'гемостаз' in text or 'Косметический' in text for text in rows.all_text_contents())
    page.locator('input[value="temporal"]').first.evaluate('(el)=>el.click()')
    pick(page,'temporal','височный лифтинг')
    assert 'Височный' in page.locator('#selOps .t').last.inner_text()
    pick(page,'smas','отслойкой smas')
    pick(page,'forehead','лобно-височный')
    assert protocol(page).locator('[data-edit-key^="final-"]').count() == 1

    line = protocol(page).get_by_text('Кровопотеря во время',exact=False)
    line.evaluate('el => { el.lastChild.textContent=" Условная запись"; el.dispatchEvent(new InputEvent("input",{bubbles:true})); }')
    page.locator('#fio').fill('Пациент Проверочный')
    assert 'Условная запись' in protocol(page).inner_text()
    page.locator('#modeSeg [data-m="exam"]').click()
    assert len(titles(page)) == 1
    page.locator('#modeSeg [data-m="hist"]').click()
    assert 'Условная запись' in protocol(page).inner_text()
    page.locator('#scen [data-sc="night"]').click()

    page.locator('#hdrBtn').click()
    settings=page.locator('#personal-dialog')
    settings.get_by_label('Вставить шапку из Word').fill('Учебный центр\nВымышленная организация')
    settings.get_by_role('button',name='Добавить вставленные строки').click()
    settings.get_by_label('ОГРН',exact=True).fill('0000000000000')
    logo = tmp/'logo.png'
    logo.write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR6sAAAAASUVORK5CYII='))
    settings.locator('input[type=file]').set_input_files(logo)
    settings.get_by_alt_text('Логотип').wait_for()
    settings.get_by_role('button',name='Бригада',exact=True).click()
    assert settings.get_by_label('ФИО',exact=True).count() == 0
    settings.get_by_role('button',name='Добавить сотрудника').click()
    settings.get_by_label('ФИО',exact=True).fill('Хирург Учебный')
    settings.get_by_label('Должность').fill('Учебный хирург')
    settings.get_by_label('Телефон').fill('000-телефон')
    settings.get_by_role('button',name='Библиотека операций').click()
    settings.get_by_label('Название новой группы').fill('Учебная группа')
    settings.get_by_role('button',name='Добавить группу').click()
    group=settings.locator('details[data-group="Учебная группа"]')
    group.get_by_role('button',name='Добавить операцию').click()
    group.get_by_label('Название в каталоге').fill('Учебная операция')
    group.get_by_label('Название в документе').fill('Модельный этап')
    group.get_by_label('Диагноз и код МКБ').fill('Z41.1 Учебное описание')
    group.get_by_label('Этап протокола').fill('Запись учебного этапа.')
    settings.get_by_role('button',name='Библиотека назначений').click()
    settings.get_by_role('button',name='Добавить набор').click()
    recommendation=settings.locator('summary',has_text='Новый набор').locator('..')
    recommendation.get_by_label('Название',exact=True).fill('Учебный набор')
    assert recommendation.get_by_label('Экземпляр набора').input_value() == 'history'
    recommendation.get_by_label('Экземпляр набора').select_option('both')
    for index, dose in enumerate(['А','Б','В'],1):
        recommendation.get_by_role('button',name='Добавить строку',exact=True).click()
        recommendation.get_by_label('Строка '+str(index),exact=True).fill('Учебная схема, доза '+dose)
    recommendation.get_by_label('Экземпляр строки 2').select_option('history')
    recommendation.get_by_label('Экземпляр строки 3').select_option('patient')
    recommendation.locator('summary').get_by_text('Привязать к операциям').click()
    recommendation.locator('summary').get_by_text('Веки',exact=True).click()
    recommendation.get_by_label('Блефаропластика верхних век',exact=True).check()
    settings.get_by_role('button',name='Закрыть').click()
    page.locator('#doctorSel').select_option(label='Хирург Учебный')
    page.locator('#secRec > summary').click()
    add_set = page.locator('#recSug').get_by_role('button',name='Учебный набор')
    add_set.click()
    assert page.locator('#recList select').evaluate_all('items=>items.map(item=>item.value)') == ['both','history','patient']
    first_download = download(page,page.locator('#docxBtn'),tmp/'one-click.docx')
    history, patient = word_sheets(first_download)[-2:]
    assert history.count('Учебная схема, доза А') == patient.count('Учебная схема, доза А') == 1
    assert 'Учебная схема, доза Б' in history and 'Учебная схема, доза Б' not in patient
    assert 'Учебная схема, доза В' in patient and 'Учебная схема, доза В' not in history
    add_set.click()
    assert page.locator('#recList .case-rec').count() == 3
    page.locator('#recNew').fill('Учебная схема без настройки')
    page.locator('#recAdd').click()
    assert page.locator('#recList select').nth(3).input_value() == 'history'
    patient=page.locator('.docbody').last.inner_text()
    assert patient.count('Учебная схема, доза А') == 1
    assert 'Учебная схема, доза Б' not in patient
    assert '000-телефон' in patient and '000-телефон' not in page.locator('.docbody').nth(-2).inner_text()
    assert page.locator('.docbody').last.get_by_text('0000000000000',exact=False).count() == 1
    updated=download(page,page.locator('#docxBtn'),tmp/'combined.docx')
    texts=assert_document(updated,7)
    assert any('Условная запись' in text for text in texts)
    assert any(re.search(r'верхних век.*трансконъюнктив.*пинч.*височный',text,re.I) for text in texts)
    assert 'word/media/logo.png' in word_details(updated)[1]
    history, patient = word_sheets(updated)[-2:]
    assert history.count('Учебная схема, доза А') == patient.count('Учебная схема, доза А') == 1
    assert 'Учебная схема без настройки' in history and 'Учебная схема без настройки' not in patient

    page.locator('#settingsBtn').click()
    settings.get_by_role('button',name='Импорт и экспорт').click()
    settings.get_by_label('Убрать телефоны бригады из HTML').check()
    standalone=download(page,settings.get_by_role('button',name='Скачать мой конструктор'),tmp/'portable.html')
    personal=download(page,settings.get_by_role('button',name='Экспорт настроек JSON'),tmp/'profile.json')
    for file in [standalone,personal]:
        assert 'Пациент Проверочный' not in file.read_text()
        assert 'Условная запись' not in file.read_text()
    assert '000-телефон' not in standalone.read_text()
    page.reload()
    assert page.locator('#fio').input_value() == ''
    page.locator('#opFilter').fill('Учебная операция')
    assert page.locator('.op-name',has_text='Учебная операция').is_visible()
    isolated=browser.new_context()
    isolated.route('**/*',route)
    fresh=isolated.new_page()
    import_url=URL+'import/'
    routes[import_url]=ROOT/'index.html'
    fresh.goto(import_url)
    fresh.locator('#settingsBtn').click()
    imported=fresh.locator('#personal-dialog')
    imported.get_by_role('button',name='Импорт и экспорт').click()
    imported.locator('input[type=file]').set_input_files(personal)
    imported.get_by_role('button',name='Создать шапку',exact=True).click()
    expect(imported.get_by_label('ОГРН',exact=True)).to_have_value('0000000000000')
    isolated.close()

    context.set_offline(True)
    offline=URL+'portable.html'
    routes[offline]=standalone
    before=len(attempts)
    page.goto(offline)
    page.set_viewport_size({'width':360,'height':800})
    assert page.locator('#fio').input_value() == ''
    pick(page,'blef_up','верхних век')
    assert page.locator('#docxBtn').is_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert_document(download(page,page.locator('#docxBtn'),tmp/'offline.docx'),6)
    assert attempts[before:] == [offline]
    assert not errors,errors
    print('Chromium: форма, сценарии, очередь, оформление Word, профили и автономная сборка проверены')


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--chromium')
    flags=parser.parse_args()
    with sync_playwright() as p, TemporaryDirectory() as directory:
        browser=p.chromium.launch(executable_path=flags.chromium,args=['--no-sandbox'])
        test(browser,Path(directory))
