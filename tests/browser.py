"""Acceptance for the static build. All HTML responses are supplied by the test."""
import argparse
import base64
import json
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


def word_sheet_paragraphs(path):
    root, _ = word_details(path)
    sheets = [[]]
    for paragraph in root.findall('w:body/w:p', NS):
        if paragraph.find('w:pPr/w:pageBreakBefore', NS) is not None:
            sheets.append([])
        sheets[-1].append(paragraph)
    return sheets


def word_sheets(path):
    return ['\n'.join(''.join(node.text or '' for node in p.findall('.//w:t', NS)) for p in paragraphs)
            for paragraphs in word_sheet_paragraphs(path)]


def assert_identical_discharge_copies(path):
    copies = word_sheet_paragraphs(path)[-2:]
    for paragraphs in copies:
        for paragraph in paragraphs:
            # Word requires a distinct drawing ID for each occurrence of a logo.
            for image in paragraph.findall('.//{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}docPr'):
                image.attrib.pop('id',None)
    assert [ElementTree.tostring(p) for p in copies[0]] == [ElementTree.tostring(p) for p in copies[1]]
    discharge = word_sheets(path)[-1]
    assert 'ПРОВЕДЕННЫЕ ОБСЛЕДОВАНИЯ, ЛЕЧЕНИЕ, МЕДИЦИНСКАЯ РЕАБИЛИТАЦИЯ:' in discharge
    assert 'экземпляр' not in discharge.lower()
    return discharge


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


def check_theme_layout(page, settings):
    open_tab = lambda name: settings.get_by_role('button',name=name,exact=True).click()
    themes = settings.locator('.sw')
    original = page.viewport_size
    for width in [1280,375]:
        page.set_viewport_size({'width':width,'height':820})
        for theme in themes.all():
            open_tab('Импорт и экспорт')
            theme.click()
            expect(theme).to_have_attribute('aria-pressed','true')
            assert page.locator('html').get_attribute('data-theme') == theme.get_attribute('data-t')
            assert settings.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
            assert settings.locator('.themes').evaluate("""el=>{
                const label=el.querySelector('span'), colors=el.querySelector('.theme-swatches');
                const a=label.getBoundingClientRect(), b=colors.getBoundingClientRect();
                return (b.left-a.right>=12||b.top-a.bottom>=10) && getComputedStyle(label).color==='rgb(24, 33, 43)';
            }""")
            open_tab('Создать шапку')
            row = settings.locator('.prefs-line').first
            assert row.evaluate("""row=>{
                const field=row.querySelector('.fld'), actions=row.querySelector('.prefs-actions');
                const a=field.getBoundingClientRect(), b=actions.getBoundingClientRect();
                return b.left-a.right>=9||b.top-a.bottom>=9;
            }""")
            assert settings.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
            open_tab('Библиотека назначений')
            settings.locator('summary',has_text='Учебный набор').click()
            row = settings.locator('.case-rec:visible').first
            assert row.evaluate("""row=>{
                const field=row.querySelector('textarea').getBoundingClientRect(), button=row.querySelector('button').getBoundingClientRect();
                return button.left-field.right>=10||button.top-field.bottom>=7;
            }""")
            assert settings.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    page.set_viewport_size(original)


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
    assert page.locator('#rec-options option').count() == 17
    assert page.locator('#recList').inner_text().strip() == ''
    assert page.locator('#primaryDiagnosis').count() == 0
    assert page.locator('#abx').input_value() == page.locator('#abxOut').input_value() == ''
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
    diagnoses = [text for text in reordered_text if text.startswith('Основное заболевание:')]
    assert len(diagnoses) == 7
    assert not any(text.startswith('Диагнозы:') for text in reordered_text)
    for diagnosis in diagnoses:
        assert diagnosis.startswith('Основное заболевание: Z41.1 ')
        assert diagnosis.count('Z41.1') == 1
        assert 'верхних век' in diagnosis and 'нижних век' in diagnosis
    page.locator('#diag1').fill('Формулировка первого врача')
    page.locator('#diag2').fill('Формулировка второго врача')
    manual_diagnosis_word = download(page,page.locator('#docxBtn'),tmp/'manual-diagnosis.docx')
    manual_text = assert_document(manual_diagnosis_word,6)
    assert [text for text in manual_text if text.startswith('Основное заболевание:')] == [
        'Основное заболевание: Формулировка первого врача. Формулировка второго врача.'] * 7
    assert not any('Z41.1' in text for text in manual_text)
    assert any(text.startswith('Осложнения основного заболевания:') for text in manual_text)
    assert any(text.startswith('Сопутствующие заболевания:') for text in manual_text)
    page.locator('[data-for=diag1]').click()
    page.locator('[data-for=diag2]').click()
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
    for index, dose in enumerate(['А','Б','В'],1):
        recommendation.get_by_role('button',name='Добавить строку',exact=True).click()
        recommendation.get_by_label('Строка '+str(index),exact=True).fill('Учебная схема, доза '+dose)
    assert recommendation.locator('select').count() == 0
    recommendation.locator('summary').get_by_text('Привязать к операциям').click()
    recommendation.locator('summary').get_by_text('Веки',exact=True).click()
    recommendation.get_by_label('Блефаропластика верхних век',exact=True).check()
    check_theme_layout(page,settings)
    settings.get_by_role('button',name='Закрыть').click()
    page.locator('#doctorSel').select_option(label='Хирург Учебный')
    page.locator('#secRec > summary').click()
    add_set = page.locator('#recSug').get_by_role('button',name='Учебный набор')
    add_set.click()
    assert page.locator('#recList select').count() == 0
    assert page.locator('#rec-options option').evaluate_all('options=>options.map(o=>o.value)') == [
        'Учебная схема, доза '+dose for dose in ['А','Б','В']]
    first_download = download(page,page.locator('#docxBtn'),tmp/'one-click.docx')
    discharge = assert_identical_discharge_copies(first_download)
    for dose in ['А','Б','В']:
        assert discharge.count('Учебная схема, доза '+dose) == 1
    assert all('Антибиотик' not in sheet for sheet in word_sheets(first_download))
    add_set.click()
    assert page.locator('#recList .case-rec').count() == 3
    page.locator('#recNew').fill('Учебная схема без настройки')
    page.locator('#recAdd').click()
    assert 'Учебная схема без настройки' in page.locator('.docbody').last.inner_text()
    assert page.locator('.docbody').last.get_by_text('0000000000000',exact=False).count() == 1
    inpatient = 'Антибиотик стационарный учебный'
    outpatient = 'Антибиотик выписной учебный'
    page.locator('#abx').fill(inpatient)
    inpatient_word = download(page,page.locator('#docxBtn'),tmp/'inpatient.docx')
    sheets = word_sheets(inpatient_word)
    assert [i for i,sheet in enumerate(sheets) if inpatient in sheet] == [2,3]
    assert all(outpatient not in sheet for sheet in sheets)
    page.locator('#abx').fill('')
    page.locator('#abxOut').fill(outpatient)
    outpatient_word = download(page,page.locator('#docxBtn'),tmp/'outpatient.docx')
    sheets = word_sheets(outpatient_word)
    assert [i for i,sheet in enumerate(sheets) if outpatient in sheet] == [5,6]
    assert all(inpatient not in sheet for sheet in sheets)
    assert_identical_discharge_copies(outpatient_word)
    page.locator('#abxOut').fill('Учебная схема, доза А')
    discharge_row = page.locator('.sheet[data-page="discharge-1"] p').filter(has_text='Дополнительные сведения о пациенте')
    discharge_row.evaluate('el => { el.lastChild.textContent=" Учебная правка выписки"; el.dispatchEvent(new InputEvent("input",{bubbles:true})); }')
    assert 'Учебная правка выписки' in page.locator('.sheet[data-page="discharge-2"]').inner_text()
    updated=download(page,page.locator('#docxBtn'),tmp/'combined.docx')
    texts=assert_document(updated,7)
    assert any('Условная запись' in text for text in texts)
    assert any(re.search(r'верхних век.*трансконъюнктив.*пинч.*височный',text,re.I) for text in texts)
    assert 'word/media/logo.png' in word_details(updated)[1]
    discharge = assert_identical_discharge_copies(updated)
    assert discharge.count('Учебная схема, доза А') == 1
    assert 'Учебная схема без настройки' in discharge
    assert 'Учебная правка выписки' in discharge

    page.locator('#settingsBtn').click()
    settings.get_by_role('button',name='Импорт и экспорт').click()
    settings.get_by_label('Убрать телефоны бригады из HTML').check()
    standalone=download(page,settings.get_by_role('button',name='Скачать мой конструктор'),tmp/'portable.html')
    personal=download(page,settings.get_by_role('button',name='Экспорт настроек JSON'),tmp/'profile.json')
    for file in [standalone,personal]:
        assert 'Пациент Проверочный' not in file.read_text()
        assert 'Условная запись' not in file.read_text()
    assert '000-телефон' not in standalone.read_text()
    old_profile = json.loads(personal.read_text())
    old_set = old_profile['profile']['recommendations'][0]
    old_set['audience'] = 'history'
    for entry, audience in zip(old_set['items'],['both','history','patient']):
        entry['audience'] = audience
    old_set['items'].append({**old_set['items'][1],'id':'duplicate','audience':'patient'})
    legacy = tmp/'legacy.json'
    legacy.write_text(json.dumps(old_profile))
    page.reload()
    assert page.locator('#fio').input_value() == ''
    page.locator('#opFilter').fill('Учебная операция')
    assert page.locator('.op-name',has_text='Учебная операция').is_visible()
    isolated=browser.new_context(accept_downloads=True)
    isolated.route('**/*',route)
    fresh=isolated.new_page()
    import_url=URL+'import/'
    routes[import_url]=ROOT/'index.html'
    fresh.goto(import_url)
    fresh.locator('#settingsBtn').click()
    imported=fresh.locator('#personal-dialog')
    imported.get_by_role('button',name='Импорт и экспорт').click()
    imported.locator('input[type=file]').set_input_files(legacy)
    imported.get_by_role('button',name='Создать шапку',exact=True).click()
    expect(imported.get_by_label('ОГРН',exact=True)).to_have_value('0000000000000')
    imported.get_by_role('button',name='Закрыть').click()
    pick(fresh,'blef_up','верхних век')
    fresh.locator('#secRec > summary').click()
    fresh.locator('#recSug').get_by_role('button',name='Учебный набор').click()
    assert fresh.locator('#recList .case-rec').count() == 3
    old_word = download(fresh,fresh.locator('#docxBtn'),tmp/'legacy-settings.docx')
    discharge = assert_identical_discharge_copies(old_word)
    for dose in ['А','Б','В']:
        assert discharge.count('Учебная схема, доза '+dose) == 1
    isolated.close()

    context.set_offline(True)
    offline=URL+'portable.html'
    routes[offline]=standalone
    before=len(attempts)
    page.goto(offline)
    page.set_viewport_size({'width':375,'height':800})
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
