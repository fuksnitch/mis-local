const VITALS = {
  adm: ['76', '120/70', '36,6'],
  post: ['72', '100/60', '36,6'],
  dis: ['72', '105/60', '36,6']
};
const LAB_FIELDS = {
  cbc:'ОАК', urine:'ОАМ', coagulation:'Гемостазиограмма', chemistry:'Биохимический анализ крови',
  serology:'Инфекционная серология', ecg:'ЭКГ', veins:'УЗИ вен', chest:'Флюорография', other:'Другие обследования'
};
const VITAL_LABELS = ['ЧСС', 'АД', 'Температура'];
const ANESTHESIA = {eth: 'Общая, КЭТН', lma: 'Общая, ЛМА', local: 'Местная'};
const ROLES = {
  surgeon: 'Хирург', assistant: 'Ассистент', anesthetist: 'Анестезиолог',
  nurse: 'Операционная сестра', anesthesiaNurse: 'Сестра-анестезист',
  second: 'Второй хирург', secondAssistant: 'Ассистент второго хирурга',
  external: 'Нештатный хирург', externalAssistant: 'Ассистент нештатного хирурга'
};
const ANAM_FIELDS = {
  allergy: 'Аллергоанамнез', habits: 'Вредные привычки', past: 'Перенесенные заболевания',
  therapy: 'Постоянная терапия', heredity: 'Наследственность', chronic: 'Хронические заболевания',
  implantHistory: 'Имплантированные медицинские изделия в анамнезе'
};
const EXAM_FIELDS = {
  compl: 'Жалобы', morbi: 'Анамнез заболевания', local: 'Локальный статус',
  dx: 'Осложнения основного заболевания', done: 'Выполнено', rec: 'Рекомендовано', concl: 'Заключение'
};
const str = value => String(value ?? '').trim();
const unique = items => [...new Set(items.map(str).filter(Boolean))];
const upper = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const blank = '________';
const localDate = date => [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
const dateText = date => date ? date.split('-').reverse().join('.') : '';
function datePlus(date, days) {
  if (!date) return '';
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return localDate(d);
}
function mins(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}
function clock(minutes) {
  const toPair = n => String(n).padStart(2, '0');
  return toPair(Math.floor(minutes / 60) % 24) + ':' + toPair(minutes % 60);
}
function locationAndImplants(op, c) {
  const implant = [
    c.implBrand, c.implVol && c.implVol + ' cc', c.implRef && 'REF ' + c.implRef,
    c.implSnR && 'SN правый ' + c.implSnR, c.implSnL && 'SN левый ' + c.implSnL
  ].filter(Boolean).join(', ');
  return op.replaceAll('{IMPL}', implant || blank)
    .replaceAll('{pat}', {f:'пациентки', m:'пациента'}[c.sex] || 'пациента');
}
function lipoVariant(op, c) {
  const zones = LIPO_ZONES.flatMap(([, items]) => items).filter(z => c.zones.has(z.id));
  if (!zones.length) return {...op, stage:'', position:'', prep:false, diagnosis:'', local:'', complaint:'', name:op.label, code:'', duration:0};
  const body = zones.some(z => !z.face);
  const face = zones.some(z => z.face);
  const back = zones.some(z => z.back);
  const front = zones.some(z => !z.back);
  const sorted = [...zones].sort((a,b) => Number(a.gen.includes('области')) - Number(b.gen.includes('области')));
  const gen = joinRu(sorted.map(z => z.gen));
  const area = sorted[0].gen.includes('области') ? gen : 'области ' + gen;
  const terms = {IN_Z:'в ' + area, OF_Z:area, POS:back && front ? 'на животе, затем на спине' : back ? 'на животе' : 'на спине', INF:c.lipoInf || blank, ASP:c.lipoAsp || blank};
  const sub = s => s.replace(/\{([A-Z_]+)\}/g, (match, key) => terms[key] ?? match);
  const value = {...op, duration:zones.reduce((sum,z) => sum + (z.dur || 30),0)};
  for (const key of ['name','diagnosis','local','complaint','position','stage']) value[key] = sub(value[key]);
  if (face && value.stage === sub(START_OPERATIONS.find(o => o.id === 'lipo').stage)) {
    value.stage = value.stage.replace('Компрессионное белье.', body ?
      'Компрессионное белье, круговая компрессионная повязка на шейно-подбородочную область.' :
      'Круговая компрессионная повязка.');
  }
  value.code = [body && 'A16.01.034.001', face && 'A16.30.058.008'].filter(Boolean).join(', ');
  return value;
}
function resolveOperation(op, c) {
  const variant = OP_VARIANTS[op.id];
  const original = START_OPERATIONS.find(item => item.id === op.id);
  let resolved = {...op};
  if (variant && original) {
    const values = {...Object.fromEntries(variant.opts.map(o => [o.id,o.def])), ...c.options[op.id]};
    const edited = {...original, protocol:original.stage, diag:original.diagnosis};
    variant.apply(edited, values);
    for (const [key, result] of Object.entries({name:edited.name, diagnosis:edited.diag, local:edited.local, complaint:edited.complaint, stage:edited.protocol})) {
      if (op[key] === original[key]) resolved[key] = result;
    }
  }
  if (op.id === 'lipo') resolved = lipoVariant(resolved, c);
  const harvest = c.options[op.id]?.omitHarvest ? '' : op.harvest;
  if (harvest && op.harvestPrep && resolved.stage.includes('{HARVEST}')) resolved.prep = true;
  resolved.stage = locationAndImplants(resolved.stage.replaceAll('{HARVEST}', harvest), c).trim();
  resolved.position = locationAndImplants(resolved.position, c);
  return resolved;
}
function caseOperations(c, profile) {
  return c.queue.map(id => profile.operations.find(o => o.id === id))
    .filter(op => op && (op.id !== 'lipo' || c.zones.size)).map(op => resolveOperation(op,c));
}
function diagnosis(ops) {
  const groups = new Map(), plain = [];
  for (const op of ops) {
    for (const part of op.diagnosis.split(/[;\n]/).map(str).filter(Boolean)) {
      const match = part.match(/^([A-ZА-Я]\d{2}(?:\.\d+)?)\s+(.+)$/i);
      if (!match) { plain.push(part); continue; }
      const code = match[1].toUpperCase();
      if (!groups.has(code)) groups.set(code,[]);
      groups.get(code).push(match[2].replace(/\.$/, ''));
    }
  }
  return [...Array.from(groups, ([code, texts]) => code + ' ' + unique(texts).join('. ') + '.'), ...unique(plain)].join(' ');
}
function protocol(c, ops, anesthesia) {
  const lines = [];
  const add = (id,text) => { if (text) lines.push([id,text]); };
  add('intro', c.protocolIntro || [
    anesthesia && 'Анестезия: ' + anesthesia + '.',
    ops.some(o => o.prep) && 'Операционное поле трехкратно обработано растворами антисептиков.'
  ].filter(Boolean).join(' '));
  const face = ops.filter(o => o.shared === 'face-compression' && o.final);
  const sourceDressings = ['Круговая компрессионная повязка.', 'Компрессионная асептическая повязка.'];
  const compatible = face.every(o => sourceDressings.includes(o.final)) || unique(face.map(o => o.final)).length === 1;
  const shared = c.mergeDressing && face.length > 1 && compatible;
  for (const op of ops) {
    if (ops.length > 1) {
      const role = op.id === '@external' ? 'external' : c.secondOn && c.secondOps.has(op.id) ? 'second' : 'surgeon';
      const name = c.secondOn || c.externalOn ? c.team[role].name : '';
      add('heading-' + op.id, [upper(op.name),name].filter(Boolean).join(' · '));
    }
    add('stage-' + op.id, [op.position, upper(op.stage)].filter(Boolean).join(' '));
    if (!(shared && face.includes(op))) add('dressing-' + op.id, op.final);
  }
  if (shared) add('shared-dressing', (face.find(o => o.id === 'smas') || face.find(o => o.id === 'endobrow') || face[0]).final);
  add('final', c.protocolFinal);
  return lines;
}
function recommendations(c, audience) {
  const ids = new Set([...c.queue, ...(c.externalOn ? ['@external'] : [])]);
  return unique(c.prescriptions.filter(item => (!item.op || ids.has(item.op)) && [audience,'both'].includes(item.audience)).map(item => item.text));
}
function timeline(c) {
  const nights = c.overnight ? Math.max(1, Math.min(7, Number.parseInt(c.nights,10) || 1)) : 0;
  const days = nights ? [
    {key:'eve', label:'Вечер дня операции', date:c.date, time:c.evening, vit:'post'},
    ...Array.from({length:nights}, (_,i) => ({
      key:'day-' + (i+1), label:'Утро, день ' + (i+2) + (i+1 === nights ? ', выписка' : ''),
      date:datePlus(c.date,i+1), time:c.morning, vit:i+1 === nights ? 'dis' : 'post'
    }))
  ] : [{key:'same-day', label:'Однодневный осмотр', date:c.date, time:c.day, vit:'post'}];
  return {nights, days:days.map(day => ({...day,...c.dayOverrides[day.key]})), dischargeDate:c.dischargeDate || datePlus(c.date,nights)};
}
function buildDocuments(c, profile) {
  const ops = caseOperations(c,profile);
  if (c.externalOn) {
    const earlier = new Set(c.queue.slice(0,c.queue.indexOf('@external')));
    ops.splice(ops.filter(op => earlier.has(op.id)).length,0,{
    id:'@external', name:c.externalOp || 'Операция нештатного хирурга', diagnosis:c.externalDiagnosis,
    stage:c.externalStage, code:c.externalCode, local:c.externalLocal, complaint:c.externalComplaint,
    duration:Number(c.externalDuration) || 0
    });
  }
  const anesthesia = c.anesthesia === 'auto' ?
    (ops.length ? ANESTHESIA[ops.some(op => op.overnight) ? 'eth' : 'lma'] : '') : ANESTHESIA[c.anesthesia];
  const names = list => list.map(o => o.name).join(', ');
  const start = c.opStart;
  const end = c.opEnd;
  const endDate = c.opEndDate || (start && end && end < start ? datePlus(c.date,1) : c.date);
  const timeStamp = (date,time) => [dateText(date),time].filter(Boolean).join(', ');
  const docs = [];
  function documentPage(id,title,date,time,role='surgeon',heading=title) {
    const rows = [];
    const add = (key,text,style='') => rows.push({key, text:String(text ?? ''), style});
    const field = (key,label,value) => add(key,label + ': ' + (str(value) || blank));
    profile.header.lines.forEach((line,i) => add('header-' + i,line,'header-line'));
    add('title',heading.toUpperCase(),'title');
    field('patient','Пациент',c.fio);
    if (c.card) field('card','Карта',c.card);
    if (c.dob) field('birth','Дата рождения',dateText(c.dob));
    if (c.sex) field('sex','Пол',{f:'женский',m:'мужской'}[c.sex]);
    if (date || time) add('date',timeStamp(date,time));
    if (c.team[role].name) field('doctor','Врач',c.team[role].name);
    docs.push({id,title,rows,logo:profile.header.logo});
    return {add,field};
  }
  function sign(page, role, patient=false) {
    const doctor = c.team[role];
    page.field('signature-' + role,ROLES[role] + ', подпись', [doctor.name,doctor.position,doctor.signature || blank].filter(Boolean).join(', '));
    if (patient && doctor.phone) page.field('phone-' + role,'Телефон врача',doctor.phone);
  }
  function anam(page, override='') {
    if (override || c.anamnesis) page.field('anamnesis','Анамнез жизни',override || c.anamnesis);
    else for (const [key,label] of Object.entries(ANAM_FIELDS)) page.field('anam-' + key,label,c[key]);
  }
  function labs(page) {
    const individual = Object.entries(LAB_FIELDS).filter(([key]) => str(c[key]));
    if (c.labs || !individual.length) page.field('labs','Результаты медицинского обследования',c.labs);
    else for (const [key,label] of individual) page.field('lab-' + key,label,c[key]);
  }
  function measured(page, stage, key='vitals') {
    const values = c.vitals[stage];
    page.add(key,VITAL_LABELS.map((label,i) => label + ': ' + (values[i].applied ? (str(values[i].value) || blank) : blank)).join(' · '));
  }
  function dx(page,list,heading='Диагноз') {
    page.field('diagnosis',heading,diagnosis(list));
    if (c.primaryDiagnosis) page.field('primary-dx','Основное заболевание',c.primaryDiagnosis);
    if (c.complications) page.field('complications','Осложнения основного заболевания',c.complications);
    if (c.concomitant) page.field('concomitant','Сопутствующие заболевания',c.concomitant);
  }
  const complaints = list => c.complaints || unique(list.map(o => o.complaint)).join('; ');
  const local = list => c.local || unique(list.map(o => o.local)).join(' ');
  if (c.mode === 'exam') {
    for (const exam of c.exams) {
      const type = EXAM_TYPES.find(([id]) => id === exam.type)[1];
      const page = documentPage(exam.id,'Осмотр ' + dateText(exam.date) + (exam.type === 'noshow' ? ' (неявка)' : ''),exam.date,exam.time,'surgeon',type);
      if (exam.type !== 'noshow') {
        page.field('operation','Операция',names(ops));
        if (c.examOperationDate) page.field('operation-date','Дата операции',dateText(c.examOperationDate));
        anam(page,c.examLife);
        dx(page,ops);
      }
      for (const [key,label] of Object.entries(EXAM_FIELDS)) {
        if (exam.type === 'noshow' && key !== 'concl') continue;
        const chips = EXAM_CHIPS.filter(chip => chip.f === key && exam.chips.has(chip.id)).map(chip => chip.t
          .replace(/\{([^|{}]+)\|([^{}]+)\}/g, (_,f,m) => c.sex === 'f' ? f : c.sex === 'm' ? m : 'Неявка пациента'));
        const area = EXAM_AREAS[exam.zone]?.find(a => a.id === exam.area)?.[exam.side];
        page.field('exam-' + key,label, [exam[key], key === 'local' && area && 'Область ' + area, ...chips].filter(Boolean).join('. ') ||
          (key === 'concl' && exam.type === 'noshow' ? 'Неявка на осмотр' : ''));
      }
      if (exam.nextDate || exam.nextTime) page.field('next','Следующий осмотр',timeStamp(exam.nextDate,exam.nextTime));
      sign(page,'surgeon');
    }
    return docs;
  }
  if (!ops.length) return docs;
  const stay = timeline(c);
  for (const [role,enabled] of [
    ['surgeon',c.consult],['second',c.secondOn && c.consult2],['external',c.externalOn && c.consultExternal]
  ]) {
    if (!enabled) continue;
    const relevant = ops.filter(o => role === 'external' ? o.id === '@external' : o.id !== '@external' && (role === 'second') === (c.secondOn && c.secondOps.has(o.id)));
    const page = documentPage('consult-' + role,'Первичный приём (консультация)' + (role === 'surgeon' ? '' : ' · ' + ROLES[role]),c[role + 'ConsultDate'],c[role + 'ConsultTime'],role,'Первичный прием');
    page.field('complaints','Жалобы',complaints(relevant));
    page.field('history','Анамнез заболевания',c.history);
    anam(page);
    page.field('local','Локальный статус',local(relevant));
    dx(page,relevant,'Предварительный диагноз');
    page.field('plan-exam','План обследования',c.examPlan);
    page.field('plan','План лечения',names(relevant));
    sign(page,role);
  }
  let page = documentPage('primary','Первичный осмотр',c.primaryDate || c.date,c.primaryTime);
  page.field('complaints','Жалобы',complaints(ops));
  page.field('history','Анамнез заболевания',c.history);
  anam(page);
  measured(page,'adm');
  page.field('height','Рост, см',c.height);
  page.field('weight','Вес, кг',c.weight);
  page.field('local','Локальный статус',local(ops));
  dx(page,ops,'Диагноз при поступлении');
  page.field('plan-exam','План обследования',c.examPlan);
  page.field('plan','План лечения',names(ops));
  sign(page,'surgeon');
  page = documentPage('preop','Предоперационный эпикриз',c.preopDate || c.date,c.preopTime);
  dx(page,ops);
  page.field('allergy','Аллергоанамнез',c.allergy);
  page.field('therapy','Постоянная терапия',c.therapy);
  page.field('implant-history','Имплантированные медицинские изделия в анамнезе',c.implantHistory);
  measured(page,'adm');
  page.field('local','Локальный статус',local(ops));
  labs(page);
  page.field('plan','Планируемое вмешательство',names(ops));
  page.field('anesthesia','Планируемая анестезия',anesthesia);
  page.field('consent','Информированное добровольное согласие',c.consent);
  sign(page,'surgeon');
  page = documentPage('protocol','Протокол операции',c.date,'','surgeon','Протокол оперативного вмешательства (операции)');
  page.field('start','Дата и время начала',timeStamp(c.date,start));
  page.field('end','Дата и время окончания',end ? timeStamp(endDate,end) : '');
  if (start && end && c.date && endDate) {
    const duration = (new Date(endDate + 'T00:00:00Z') - new Date(c.date + 'T00:00:00Z')) / 60000 + mins(end) - mins(start);
    if (duration > 0) page.field('duration','Продолжительность, мин',duration);
  }
  page.field('name','Наименование оперативного вмешательства',names(ops));
  page.field('code','Код согласно номенклатуре медицинских услуг',unique(ops.flatMap(o => str(o.code).split(','))).join(', '));
  dx(page,ops,'Диагноз до и после оперативного вмешательства');
  page.field('blood','Группа крови и резус-принадлежность',c.blood);
  page.field('anesthesia','Вид анестезиологического пособия',anesthesia);
  if (c.premedication) page.field('premedication','Премедикация',c.premedication);
  page.add('protocol-title','Описание оперативного вмешательства','title');
  protocol(c,ops,anesthesia).forEach(([key,text]) => page.add(key,text));
  page.field('blood-loss','Кровопотеря',c.bloodLoss);
  for (const [key,label] of Object.entries({opComplications:'Интраоперационные осложнения', devices:'Оборудование', count:'Подсчет операционного материала', pathology:'Материал для морфологического исследования'})) page.field(key,label,c[key]);
  for (const role of Object.keys(ROLES)) {
    if (role.startsWith('second') && !c.secondOn) continue;
    if (role.startsWith('external') && !c.externalOn) continue;
    if (['anesthetist','anesthesiaNurse'].includes(role) && c.anesthesia === 'local' && !c.team[role].name) continue;
    sign(page,role);
  }
  for (const day of stay.days) {
    page = documentPage('stay-' + day.key,'Осмотр лечащим врачом (' + day.label.toLowerCase() + ')',day.date,day.time,'surgeon','Осмотр лечащим врачом');
    page.field('operation','Операция',names(ops));
    page.field('complaints','Жалобы',day.complaints);
    measured(page,day.vit);
    page.field('local','Локальный статус',day.local);
    dx(page,ops);
    page.field('done','Выполненные вмешательства',day.done);
    page.field('plan','План лечения',day.plan);
    sign(page,'surgeon');
  }
  for (const [id,label] of [['history','экземпляр 1 (в историю)'],['patient','экземпляр 2 (пациенту)']]) {
    page = documentPage('discharge-' + id,'Выписной эпикриз · ' + label,stay.dischargeDate,c.dischargeTime,'surgeon','Выписной эпикриз');
    if (profile.header.ogrn) page.field('ogrn','ОГРН',profile.header.ogrn);
    page.field('admission','Госпитализация',timeStamp(c.admissionDate || c.date,c.admissionTime));
    page.field('discharge','Выписка',timeStamp(stay.dischargeDate,c.dischargeTime));
    page.field('bed-days','Дней в стационаре',stay.nights+1);
    dx(page,ops,'Заключительный клинический диагноз');
    page.add('admission-state','Состояние при поступлении','title');
    measured(page,'adm','admission-vitals');
    page.field('admission-local','Локальный статус',local(ops));
    labs(page);
    page.field('operation','Оперативные вмешательства',names(ops));
    page.field('operation-date','Дата операции',dateText(c.date));
    page.field('anesthesia','Вид анестезиологического пособия',anesthesia);
    if (id === 'history' && c.administered) page.field('administered','Применение лекарственных препаратов',c.administered);
    page.add('discharge-state','Состояние при выписке','title');
    measured(page,'dis','discharge-vitals');
    page.field('discharge-local','Локальный статус',c.dischargeLocal);
    const recs = recommendations(c,id);
    if (recs.length) {
      page.add('recommendations','Рекомендации','title');
      recs.forEach(rec => page.add('recommendation-' + rec,rec));
    }
    sign(page,'surgeon',id === 'patient');
    if (c.secondOn) sign(page,'second',id === 'patient');
    if (c.externalOn) sign(page,'external');
  }
  return docs;
}

const XML_NS = 'http://schemas.openxmlformats.org';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function xml(s) {
  return String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'')
    .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
function wordBlob(docs) {
  const logo = docs.find(doc => doc.logo)?.logo;
  const files = [];
  let drawing = '';
  let imageType = '';
  if (logo) {
    imageType = logo.startsWith('data:image/png') ? 'png' : 'jpeg';
    files.push({name:'word/media/logo.'+imageType,data:Uint8Array.from(atob(logo.split(',')[1]), c => c.charCodeAt(0))});
    const img = document.querySelector('.docbody img');
    const width = Math.max(1,img?.naturalWidth || 120);
    const height = Math.max(1,img?.naturalHeight || 72);
    const scale = Math.min(120 / width,72 / height);
    const cx = Math.round(width * scale * 9525), cy = Math.round(height * scale * 9525);
    drawing = '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="'+cx+'" cy="'+cy+'"/>' +
      '<wp:docPr id="IMAGE_ID" name="Логотип"/><a:graphic><a:graphicData uri="'+XML_NS+'/drawingml/2006/picture"><pic:pic>' +
      '<pic:nvPicPr><pic:cNvPr id="0" name="Logo"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
      '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
    files.push({name:'word/_rels/document.xml.rels',data:XML+'<Relationships xmlns="'+XML_NS+'/package/2006/relationships"><Relationship Id="rIdLogo" Type="'+XML_NS+'/officeDocument/2006/relationships/image" Target="media/logo.'+imageType+'"/></Relationships>'});
  }
  const pages = docs.map((doc,i) => {
    const page = doc.rows.map(({text,style},j) => {
      const properties = (i && !j && !doc.logo ? '<w:pageBreakBefore/>' : '') + '<w:spacing w:after="75"/>' +
        (style ? '<w:jc w:val="center"/>' : '');
      const content = text.split('\n').map(line => '<w:t xml:space="preserve">'+xml(line)+'</w:t>').join('<w:br/>');
      return '<w:p><w:pPr>'+properties+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>' +
        (style==='title'?'<w:b/>':'')+'<w:sz w:val="22"/></w:rPr>'+content+'</w:r></w:p>';
    }).join('');
    if (!doc.logo) return page;
    const image = drawing.replace('IMAGE_ID',String(i+1));
    return (i ? image.replace('<w:pPr>','<w:pPr><w:pageBreakBefore/>') : image) + page;
  }).join('');
  files.push(
    {name:'[Content_Types].xml',data:XML+'<Types xmlns="'+XML_NS+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      (logo ? '<Default Extension="'+imageType+'" ContentType="image/'+imageType+'"/>' : '') +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'},
    {name:'_rels/.rels',data:XML+'<Relationships xmlns="'+XML_NS+'/package/2006/relationships"><Relationship Id="rId1" Type="'+XML_NS+'/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'},
    {name:'word/document.xml',data:XML+'<w:document xmlns:w="'+XML_NS+'/wordprocessingml/2006/main" xmlns:wp="'+XML_NS+'/drawingml/2006/wordprocessingDrawing" xmlns:a="'+XML_NS+'/drawingml/2006/main" xmlns:pic="'+XML_NS+'/drawingml/2006/picture" xmlns:r="'+XML_NS+'/officeDocument/2006/relationships"><w:body>'+pages+
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1000" w:bottom="1134" w:left="1250"/></w:sectPr></w:body></w:document>'}
  );
  return zipStore(files);
}
