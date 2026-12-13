const $ = id => document.getElementById(id);
const uid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4)),n => n.toString(16)).join('-');
const node = (tag, className='', text='') => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};
function button(text, run, className='') {
  const el = node('button',className,text);
  el.type = 'button';
  el.addEventListener('click',run);
  return el;
}
function box(className, ...children) {
  const el = node('div',className);
  el.append(...children.filter(Boolean));
  return el;
}
function input(label, value, change, type='text', config={}) {
  const control = node(type === 'textarea' ? 'textarea' : type === 'select' ? 'select' : 'input');
  if (control.tagName === 'INPUT') control.type = type;
  if (type === 'select') {
    for (const [key,text] of config.choices) {
      const option = node('option','',text);
      option.value = key;
      control.append(option);
    }
  }
  control.value = value ?? '';
  if (type === 'text' || type === 'search' || type === 'textarea') control.autocomplete = 'off';
  if (config.id) control.id = config.id;
  if (config.placeholder) control.placeholder = config.placeholder;
  if (config.min != null) control.min = config.min;
  if (config.max != null) control.max = config.max;
  control.addEventListener(type === 'select' || config.commit ? 'change' : 'input',() => change(control.value));
  const parent = node('label','field');
  parent.append(node('span','',label),control);
  return parent;
}
function check(label, value, change) {
  const element = node('label','check');
  const control = node('input');
  control.type = 'checkbox';
  control.checked = !!value;
  control.addEventListener('change',() => change(control.checked));
  element.append(control,node('span','',label));
  return element;
}
function details(title, body, className='case-card', open=false) {
  const wrapper = node('details',className);
  wrapper.open = open;
  wrapper.append(node('summary','',title),body);
  return wrapper;
}
function download(content,name) {
  const url = URL.createObjectURL(content);
  const anchor = node('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
function newExam(previous) {
  return {
    id:'exam-' + uid(), type:'plan', date:previous?.nextDate || (previous ? datePlus(previous.date,3) : localDate(new Date())),
    time:previous?.nextTime || previous?.time || '10:00',
    zone:'', area:'', side:'both', nextDate:'', nextTime:'', chips:new Set()
  };
}
function newCase(mode='hist') {
  return {
    mode, queue:[], options:Object.create(null), zones:new Set(), secondOps:new Set(), prescriptions:[],
    team:Object.fromEntries(Object.keys(ROLES).map(key => [key,{name:'',position:'',phone:'',signature:''}])),
    date:localDate(new Date()), anesthesia:'auto', overnight:false, nights:'1', opStart:'10:00', opEnd:'',
    primaryTime:'09:00', preopTime:'09:30', evening:'20:00', morning:'10:00', day:'12:00',
    dischargeTime:'14:00', dayOverrides:{}, mergeDressing:true,
    vitals:Object.fromEntries(Object.entries(VITALS).map(([key, values]) => [key,values.map(value => ({value,applied:false}))])),
    exams:mode === 'exam' ? [newExam()] : []
  };
}
let current = newCase();
let profile;
let pristineHTML;
let documentEdits = new Map();
let model = [];
let query = '';
let opGroups = new Map();
const sectionBodies = {};
const config = (key,label,type,options={}) => input(label,current[key],value => {
  current[key] = value;
  if (key === 'dischargeTime') current.dischargeTimeTouched = true;
  if (options.update) options.update();
  refreshDocuments();
},type,options);
function fieldList(fields, type='text') {
  return Object.entries(fields).map(([key,label]) => config(key,label,type));
}
function section(id,title,open=false) {
  const body = box('section-body stack');
  const sec = details(title,body,'section',open);
  sec.id = 'sec-' + id;
  sectionBodies[id] = body;
  return sec;
}
function renderForm(reset=false) {
  const host = $('form-sections');
  const opened = new Set([...host.querySelectorAll('.section[open]')].map(el => el.id));
  host.replaceChildren(
    section('patient','Пациент',true),section('operations','Операции',true),
    current.mode === 'hist' ? section('stay','Госпитализация') : section('exam','Осмотры',true),
    section('anam','Анамнез'),
    ...(current.mode === 'hist' ? [section('labs','Обследование'),section('rec','Назначения')] : []),
    section('team',current.mode === 'exam' ? 'Врач' : 'Бригада')
  );
  if (!reset && opened.size) for (const child of host.children) {
    if (opened.has(child.id)) child.open = true;
  }
  $('history-mode').setAttribute('aria-pressed', current.mode === 'hist');
  $('exam-mode').setAttribute('aria-pressed', current.mode === 'exam');
  renderPatient();
  renderOperations();
  if (current.mode === 'hist') {
    renderStay();
    renderLabs();
    renderPrescriptions();
  } else renderExams();
  renderAnam();
  renderTeam();
}
function renderPatient() {
  sectionBodies.patient.replaceChildren(
    config('fio','ФИО пациента','text',{id:'fio'}),
    box('grid',config('card','Номер карты'),config('dob','Дата рождения','date'),config('sex','Пол','select',{
      choices:[['',''],['f','Женский'],['m','Мужской']]
    }))
  );
}
function renderAnam() {
  sectionBodies.anam.replaceChildren(
    config('anamnesis','Анамнез жизни одним текстом','textarea',{id:'anamnesis',placeholder:'Вставьте готовый текст из буфера'}),
    box('grid',...fieldList(ANAM_FIELDS)),
    config('history','Анамнез заболевания','textarea'),
    config('concomitant','Сопутствующие заболевания'),
    config('complications','Осложнения основного заболевания')
  );
}
function conditionsChanged() {
  renderOperations();
  if (current.mode === 'hist') {
    updateTimeHints();
    renderPrescriptions();
  }
  renderTeam();
  refreshDocuments();
}
function setInQueue(id,on) {
  if (on && !current.queue.includes(id)) current.queue.push(id);
  if (!on) current.queue = current.queue.filter(key => key !== id);
  if (id === '@external') current.externalOn = on;
  const big = caseOperations(current,profile).some(o => o.overnight);
  if (big && !current.hadBig && !current.scenarioChosen) {
    current.overnight = true;
    if (!current.dischargeTimeTouched) current.dischargeTime = '12:00';
    if (current.mode === 'hist') renderStay();
  }
  current.hadBig = big;
  conditionsChanged();
}
function renderOperations() {
  const search = input('Поиск операций',query,value => {
    query = value;
    renderCatalog();
  },'search',{id:'operation-search',placeholder:'Название операции'});
  const queue = node('ol','queue');
  current.queue.forEach((id,i) => {
    const op = profile.operations.find(o => o.id === id);
    if (!op && id !== '@external') return;
    const el = node('li','',op ? resolveOperation(op,current).name : current.externalOp || 'Операция нештатного хирурга');
    const move = (offset, direction) => {
      const target = i + offset;
      [current.queue[i],current.queue[target]] = [current.queue[target],current.queue[i]];
      conditionsChanged();
      document.querySelectorAll('.queue li')[target]?.querySelector('[data-direction="' + direction + '"]')?.focus();
    };
    const up = button('Вверх',() => move(-1,'up'));
    const down = button('Вниз',() => move(1,'down'));
    up.dataset.direction = 'up';
    down.dataset.direction = 'down';
    up.disabled = i === 0;
    down.disabled = i === current.queue.length - 1;
    el.append(box('actions',up,down,button('Убрать',() => setInQueue(id,false))));
    queue.append(el);
  });
  const catalog = box('stack');
  catalog.id = 'catalog';
  sectionBodies.operations.replaceChildren(search,
    ...(current.queue.length ? [node('h3','','Очередь операций'),queue] : []),catalog);
  if (current.mode === 'hist') sectionBodies.operations.append(details('Тексты и сведения об операции',box('case-body stack',
    ...fieldList({primaryDiagnosis:'Основное заболевание',complaints:'Жалобы',local:'Локальный статус',bloodLoss:'Кровопотеря'}),
    ...fieldList({protocolIntro:'Общая вводная протокола',protocolFinal:'Общий финал протокола'},'textarea'),
    check('Одна общая компрессионная повязка для совместимых этапов лица',current.mergeDressing,value => {
      current.mergeDressing = value;
      refreshDocuments();
    }),
    ...fieldList({premedication:'Премедикация',opComplications:'Интраоперационные осложнения',devices:'Оборудование',count:'Подсчет операционного материала',pathology:'Материал для морфологического исследования'})
  )));
  renderCatalog();
}
function renderCatalog() {
  const search = query.trim().toLocaleLowerCase('ru').replaceAll('ё','е').split(/\s+/).filter(Boolean);
  const catalog = $('catalog');
  catalog.replaceChildren();
  let implantFieldsShown = false;
  for (const group of profile.groups) {
    const operations = profile.operations.filter(o => o.group === group &&
      search.every(term => [o.label,o.name,o.code].join(' ').toLocaleLowerCase('ru').replaceAll('ё','е').includes(term)));
    if (!operations.length) continue;
    const card = node('details','op-group');
    card.open = !!search.length || (opGroups.get(group) ?? operations.some(op => current.queue.includes(op.id)));
    card.addEventListener('click', event => {
      if (event.target.closest('summary')?.parentNode === card) opGroups.set(group,!card.open);
    });
    card.append(node('summary','',group + ' · ' + operations.length));
    for (const op of operations) {
      const chosen = current.queue.includes(op.id);
      card.append(check(op.label,chosen,on => setInQueue(op.id,on)));
      if (!chosen) continue;
      const opts = current.options[op.id] ??= {};
      const extra = box('case-body stack');
      for (const option of OP_VARIANTS[op.id]?.opts || []) {
        const val = opts[option.id] ?? option.def;
        const change = value => {
          opts[option.id] = value;
          updateQueueLabels();
          updateTimeHints();
          refreshDocuments();
        };
        extra.append(option.type === 'check' ? check(option.label,val,change) :
          input(option.label,val,change,option.type === 'text' ? 'text' : 'select',{choices:option.choices,placeholder:option.ph}));
      }
      if (op.harvest) extra.append(check('Жировая ткань уже подготовлена для этого этапа',opts.omitHarvest,on => {
        opts.omitHarvest = on;
        refreshDocuments();
      }));
      if (op.id === 'lipo') {
        for (const [title,zones] of LIPO_ZONES) extra.append(details(title,box('case-body stack',...zones.map(zone =>
          check(zone.label,current.zones.has(zone.id),on => {
            if (on) current.zones.add(zone.id); else current.zones.delete(zone.id);
            updateQueueLabels();
            updateTimeHints();
            refreshDocuments();
          })))));
        extra.append(box('grid',config('lipoInf','Инфильтрация, мл'),config('lipoAsp','Аспират, мл')));
      }
      if (op.implants && !implantFieldsShown) {
        implantFieldsShown = true;
        extra.append(node('h4','','Эндопротезы'),box('grid',...fieldList({
          implBrand:'Производитель',implVol:'Объём, cc',implRef:'REF',implSnR:'SN правый',implSnL:'SN левый'
        })));
      }
      if (extra.childElementCount) card.append(extra);
    }
    catalog.append(card);
  }
  if (!catalog.childElementCount) catalog.append(node('p','hint','Операции не найдены'));
}
function updateQueueLabels() {
  const labels = new Map(caseOperations(current,profile).map(op => [op.id,op.name]));
  document.querySelectorAll('.queue li').forEach((li,i) => {
    const id = current.queue[i];
    li.firstChild.data = id === '@external' ? current.externalOp || 'Операция нештатного хирурга' :
      labels.get(id) || profile.operations.find(op => op.id === id)?.label || '';
  });
}
function renderStay() {
  const setScenario = (overnight,anesthesia) => {
    current.scenarioChosen = true;
    current.overnight = overnight;
    current.anesthesia = anesthesia;
    if (!current.dischargeTimeTouched) current.dischargeTime = overnight ? '12:00' : '14:00';
    renderStay();
    refreshDocuments();
  };
  const scenarios = [[true,'auto','Наркоз + ночь'],[false,'auto','Наркоз, 1 день'],[false,'local','Местная, 1 день']];
  const scenarioButtons = scenarios.map(([overnight,anesthesia,title]) => {
    const el = button(title,() => setScenario(overnight,anesthesia));
    el.setAttribute('aria-pressed', current.overnight === overnight && ((current.anesthesia === 'local') === (anesthesia === 'local')));
    return el;
  });
  const updateStay = () => { renderStay(); refreshDocuments(); };
  const hint = node('p','hint');
  hint.id = 'time-hint';
  const stay = timeline(current);
  const days = stay.days.map(day => {
    const set = (key,value) => {
      (current.dayOverrides[day.key] ??= {})[key] = value;
      refreshDocuments();
    };
    return details(day.label,box('case-body stack',
      box('grid',input('Дата осмотра',day.date,value => set('date',value),'date'),
        input('Время осмотра',day.time,value => set('time',value),'time')),
      ...Object.entries({complaints:'Жалобы',local:'Локальный статус',done:'Выполненные вмешательства',plan:'План лечения'})
        .map(([key,label]) => input(label,day[key],value => set(key,value),'textarea'))
    ));
  });
  const consult = (key,label) => check(label,current[key],on => { current[key] = on; updateStay(); });
  const consultDates = role => box('grid', config(role + 'ConsultDate','Дата консультации','date'),config(role + 'ConsultTime','Время консультации','time'));
  sectionBodies.stay.replaceChildren(
    box('seg',...scenarioButtons),
    box('grid',config('date','Дата операции','date',{commit:true,update:updateStay}),
      config('anesthesia','Анестезия','select',{choices:[['auto','Авто (КЭТН / ЛМА)'],...Object.entries(ANESTHESIA)],update:updateStay})),
    check('Оставляем на ночь',current.overnight,on => setScenario(on,current.anesthesia)),
    current.overnight ? config('nights','Ночей в стационаре','number',{min:1,max:7,commit:true,update:updateStay}) : '',
    node('h4','','Операция'),
    box('grid',config('opStart','Начало','time',{update:updateTimeHints}),config('opEnd','Окончание','time',{update:updateTimeHints}),
      config('opEndDate','Дата окончания, если отличается','date')),
    hint,
    node('h4','','Госпитализация и документы'),
    box('grid',config('admissionDate','Дата поступления, если отличается','date'),config('admissionTime','Время поступления','time')),
    box('grid',config('primaryDate','Дата первичного осмотра, если отличается','date'),config('primaryTime','Время первичного осмотра','time')),
    box('grid',config('preopDate','Дата предоперационного эпикриза, если отличается','date'),config('preopTime','Время предоперационного эпикриза','time')),
    ...days,
    box('grid',config('dischargeDate','Дата выписки','date',{placeholder:stay.dischargeDate}),config('dischargeTime','Время выписки','time')),
    node('p','hint','Дата выписки по сроку госпитализации: ' + dateText(stay.dischargeDate)),
    consult('consult','Первичный приём (консультация)'),current.consult ? consultDates('surgeon') : '',
    current.secondOn ? consult('consult2','Консультация второго врача') : '',
    current.secondOn && current.consult2 ? consultDates('second') : '',
    current.externalOn ? consult('consultExternal','Консультация нештатного хирурга') : '',
    current.externalOn && current.consultExternal ? consultDates('external') : '',
    config('dischargeLocal','Локальный статус при выписке','textarea'),
    config('administered','Применённые лекарственные препараты','textarea'),
    config('consent','Информированное добровольное согласие'),
    config('examPlan','План обследования','textarea')
  );
  updateTimeHints();
}
function updateTimeHints() {
  const target = $('time-hint');
  if (!target) return;
  const duration = caseOperations(current,profile).reduce((sum,op) => sum + (Number(op.duration) || 0),0) +
    (current.externalOn ? Number(current.externalDuration) || 0 : 0);
  if (!current.opStart || !duration) { target.textContent = ''; return; }
  const end = mins(current.opStart) + duration + 10;
  const actualEnd = current.opEnd ? mins(current.opEnd) + (current.opEnd < current.opStart ? 1440 : 0) : end;
  const offset = current.overnight ? 60 : 30;
  const review = Math.ceil((actualEnd + offset) / 5) * 5;
  const format = minutes => clock(minutes) + (minutes >= 1440 ? ' (следующий день)' : '');
  target.textContent = 'Расчётное окончание ' + format(end) + ' · ориентир для осмотра ' + format(review) +
    (current.overnight ? '' : ' · для выписки ' + format(review+60));
}
function renderLabs() {
  const vitals = box('vitals',node('span',''),...VITAL_LABELS.map(label => node('strong','',label)));
  const states = {adm:'При поступлении',post:'После операции',dis:'При выписке'};
  for (const [stage,label] of Object.entries(states)) {
    vitals.append(node('strong','',label));
    current.vitals[stage].forEach((item,i) => {
      const field = input('',item.value,value => {
        item.value = value;
        item.applied = !!str(value);
        refreshDocuments();
      },'text',{id:stage + '-vital-' + i});
      field.querySelector('span').remove();
      field.querySelector('input').setAttribute('aria-label',label + ', ' + VITAL_LABELS[i]);
      vitals.append(field);
    });
  }
  sectionBodies.labs.replaceChildren(box('grid',config('height','Рост, см','number'),config('weight','Вес, кг','number'),
    config('blood','Группа крови','select',{choices:[['',''],...['0 (I)','A (II)','B (III)','AB (IV)'].flatMap(x => ['Rh+','Rh−'].map(r => [x+' '+r,x+' '+r]))]})),
    vitals,node('p','hint','Начальные значения перенесены из старой формы. В документы идут изменённые значения или значения, применённые после сверки.'),
    button('Применить показатели после сверки',() => {
      Object.values(current.vitals).flat().forEach(item => { item.applied = !!str(item.value); });
      refreshDocuments();
    }),details('Отдельные результаты обследования',box('case-body stack',...fieldList(LAB_FIELDS))),config('labs','Результаты обследования одним текстом','textarea',{id:'labs',placeholder:'Вставьте готовые результаты из буфера'}));
}
function renderTeam() {
  const gate = (key,label,update) => check(label,current[key],on => {
    current[key] = on;
    if (update) update(on);
    if (current.mode === 'hist') renderStay();
    renderTeam();
    refreshDocuments();
  });
  const roles = current.mode === 'exam' ? ['surgeon'] : ['surgeon','assistant','anesthetist','nurse','anesthesiaNurse'];
  if (current.mode === 'hist' && current.secondOn) roles.push('second','secondAssistant');
  if (current.mode === 'hist' && current.externalOn) roles.push('external','externalAssistant');
  const fields = roles.map(role => {
    const record = current.team[role];
    const choices = profile.staff.filter(p => p.role === role || p.role === 'surgeon' && ['second','external'].includes(role) ||
      p.role === 'assistant' && ['secondAssistant','externalAssistant'].includes(role));
    const picker = choices.length && input('Из справочника',record.id,id => {
      const person = choices.find(p => p.id === id);
      if (person) Object.assign(record,{id,name:person.name,position:person.position,phone:person.phone});
      else record.id = '';
      renderTeam();
      refreshDocuments();
    },'select',{choices:[['','Ручной ввод'],...choices.map(p => [p.id,p.name])]});
    return details(ROLES[role],box('case-body stack',picker,...Object.entries({name:'ФИО',position:'Должность',phone:'Телефон',signature:'Подпись'})
      .map(([key,label]) => ['assistant','anesthetist','nurse','anesthesiaNurse','secondAssistant','external','externalAssistant'].includes(role) && key === 'phone' ? null :
        input(label,record[key],value => { record[key] = value; refreshDocuments(); }))
    ),'case-card',role === 'surgeon');
  });
  const secondOps = current.secondOn && current.mode === 'hist' ? box('stack',node('h4','','Операции второго врача'),
    ...caseOperations(current,profile).map(op => check(op.name,current.secondOps.has(op.id),on => {
      if (on) current.secondOps.add(op.id); else current.secondOps.delete(op.id);
      refreshDocuments();
    }))) : null;
  sectionBodies.team.replaceChildren(...fields, ...(current.mode === 'hist' ? [
    gate('secondOn','Добавить второго хирурга'), ...(secondOps ? [secondOps] : []),
    gate('externalOn','Добавить нештатного хирурга',on => setInQueue('@external',on)),
    ...(current.externalOn ? [box('stack',
      config('externalOp','Название операции','text',{update:updateQueueLabels}),
      config('externalCode','Код вмешательства'),config('externalDuration','Продолжительность, мин','number',{update:updateTimeHints}),
      ...fieldList({externalDiagnosis:'Диагноз и код МКБ',externalComplaint:'Жалобы',externalLocal:'Локальный статус',externalStage:'Этап операции'},'textarea')
    )] : [])
  ] : []));
}
function renderPrescriptions() {
  const host = sectionBodies.rec;
  if (!host || current.mode !== 'hist') return;
  const selected = caseOperations(current,profile);
  const choices = [['','Для случая'],...selected.map(op => [op.id,op.name])];
  if (current.externalOn) choices.push(['@external',current.externalOp || 'Операция нештатного хирурга']);
  const suggestions = [];
  for (const set of profile.sets) {
    for (const op of selected.filter(o => set.operations.includes(o.id))) {
      suggestions.push(button(set.name + ' · ' + op.label,() => {
        set.items.forEach(text => current.prescriptions.push({id:uid(),op:op.id,text,audience:''}));
        renderPrescriptions();
        refreshDocuments();
      },'chip'));
    }
  }
  const cards = current.prescriptions.filter(item => choices.some(([id]) => id === item.op)).map(item => {
    const audience = input('Экземпляр',item.audience,value => {
      item.audience = value; refreshDocuments();
    },'select',{choices:[['','Выбрать'],['history','В историю'],['patient','Пациенту'],['both','В оба']]});
    const text = input('Текст назначения',item.text,value => { item.text = value; refreshDocuments(); },'textarea');
    const op = input('Операция',item.op,value => { item.op = value; refreshDocuments(); },'select',{choices});
    return details(str(item.text).split('\n')[0] || 'Новое назначение',box('case-body stack',text,op,audience,
      button('Убрать назначение',() => {
        current.prescriptions = current.prescriptions.filter(x => x.id !== item.id);
        renderPrescriptions();
        refreshDocuments();
      })
    ),'case-card',true);
  });
  host.replaceChildren(...(suggestions.length ? [box('chips',...suggestions)] : []),...cards,
    button('Добавить назначение',() => {
      current.prescriptions.push({id:uid(),op:'',text:'',audience:''});
      renderPrescriptions();
    },'chip'));
}
function renderExams(openId) {
  const host = sectionBodies.exam;
  const open = new Set([...host.querySelectorAll('details[data-exam][open]')].map(el => el.dataset.exam));
  const zones = Object.keys(EXAM_AREAS);
  const labels = {eyes:'Веки',face:'Лицо и шея',nose:'Нос',jaw:'Челюсть',breast:'Молочные железы',body:'Тело',ear:'Уши',intim:'Интимная область',skin:'Кожа'};
  const cards = current.exams.map((exam,i) => {
    const update = (key,value,rebuild=false) => {
      exam[key] = value;
      if (rebuild) renderExams(exam.id);
      refreshDocuments();
    };
    const examInput = (key,label,type,opts) => input(label,exam[key],value => update(key,value,!!opts?.rebuild),type,opts);
    const fields = Object.entries(EXAM_FIELDS).filter(([key]) => exam.type !== 'noshow' || key === 'concl').map(([key,label]) => {
      const chips = EXAM_CHIPS.filter(chip => chip.f === key && (chip.z === 'all' || !exam.zone || chip.z?.includes(exam.zone) || exam.chips.has(chip.id)));
      const choices = chips.map(chip => {
        const text = chip.t.replace(/\{([^|{}]+)\|([^{}]+)\}/g,'$1');
        const el = button(text,() => {
          if (exam.chips.has(chip.id)) exam.chips.delete(chip.id); else exam.chips.add(chip.id);
          el.setAttribute('aria-pressed',exam.chips.has(chip.id));
          refreshDocuments();
        },'chip');
        el.setAttribute('aria-pressed',exam.chips.has(chip.id));
        return el;
      });
      return box('stack',examInput(key,label,'textarea'), choices.length ? details('Формулировки',box('case-body chips',...choices)) : null);
    });
    const card = details('Осмотр ' + (i+1),box('case-body stack',
      examInput('type','Тип осмотра','select',{choices:EXAM_TYPES,rebuild:true}),
      box('grid',examInput('date','Дата осмотра','date'),examInput('time','Время осмотра','time')),
      ...(exam.type !== 'noshow' ? [box('grid',examInput('zone','Зона','select',{choices:[['',''],...zones.map(z => [z,labels[z] || z])],rebuild:true}),
        examInput('area','Область','select',{choices:[['',''],...(EXAM_AREAS[exam.zone] || []).map(a => [a.id,a.label])]}),
        examInput('side','Сторона','select',{choices:[['both','Обе стороны'],['r','Правая'],['l','Левая']]}))] : []),
      ...fields,box('grid',examInput('nextDate','Дата следующего осмотра','date'),examInput('nextTime','Время следующего осмотра','time')),
      button('Убрать осмотр',() => { current.exams = current.exams.filter(x => x !== exam); renderExams(); refreshDocuments(); })
    ),'case-card',openId ? exam.id === openId : open.size ? open.has(exam.id) : i === 0);
    card.dataset.exam = exam.id;
    return card;
  });
  host.replaceChildren(config('examOperationDate','Дата операции','date'),config('examLife','Анамнез жизни для осмотра','textarea'),...cards,
    button('Следующий осмотр',() => {
      const exam = newExam(current.exams.at(-1));
      current.exams.push(exam);
      renderExams(exam.id);
      refreshDocuments();
    }));
}
function showDocuments() {
  const host = $('sheets');
  const nav = $('doc-nav');
  if (!model.length) {
    host.replaceChildren(node('p','empty',current.mode === 'hist' ? 'Выберите операции, чтобы собрать историю болезни' : 'Добавьте осмотр'));
    nav.replaceChildren();
    return;
  }
  if (host.firstElementChild?.classList.contains('empty')) host.replaceChildren();
  const oldPages = new Map([...host.children].map(el => [el.dataset.id,el]));
  const oldButtons = new Map([...nav.children].map(el => [el.dataset.id,el]));
  model.forEach((doc,index) => {
    const sheet = oldPages.get(doc.id) || node('article','sheet');
    const heading = sheet.querySelector('h3') || node('h3');
    const body = sheet.querySelector('.docbody') || box('docbody');
    if (!sheet.hasChildNodes()) sheet.append(heading,body);
    if (heading.textContent !== doc.title) heading.textContent = doc.title;
    sheet.dataset.id = doc.id;
    let logo = body.querySelector('img');
    if (doc.logo) {
      if (!logo) {
        logo = node('img');
        logo.alt = 'Логотип';
        body.prepend(logo);
      }
      if (logo.getAttribute('src') !== doc.logo) logo.src = doc.logo;
    } else if (logo) logo.remove();
    const oldRows = new Map([...body.querySelectorAll('p')].map(el => [el.dataset.key,el]));
    let position = doc.logo ? 1 : 0;
    for (const row of doc.rows) {
      const line = oldRows.get(row.key) || node('p');
      line.dataset.key = row.key;
      line.className = row.style;
      if (!line.hasAttribute('contenteditable')) {
        line.contentEditable = 'plaintext-only';
        line.setAttribute('aria-label','Строка документа');
      }
      if (line !== document.activeElement && line.textContent !== row.text) line.textContent = row.text;
      if (body.children[position] !== line) body.insertBefore(line,body.children[position] || null);
      oldRows.delete(row.key);
      position++;
    }
    oldRows.forEach(el => el.remove());
    if (host.children[index] !== sheet) host.insertBefore(sheet,host.children[index] || null);
    oldPages.delete(doc.id);
    const link = oldButtons.get(doc.id) || button(doc.title,() => sheet.scrollIntoView({block:'start'}));
    if (link.textContent !== doc.title) link.textContent = doc.title;
    link.dataset.id = doc.id;
    if (nav.children[index] !== link) nav.insertBefore(link,nav.children[index] || null);
    oldButtons.delete(doc.id);
  });
  oldPages.forEach(el => el.remove());
  oldButtons.forEach(el => el.remove());
}
function refreshDocuments() {
  model = buildDocuments(current,profile);
  for (const doc of model) {
    const edits = documentEdits.get(doc.id);
    if (edits) for (const row of doc.rows) if (edits.has(row.key)) row.text = edits.get(row.key);
  }
  showDocuments();
  $('download-word').disabled = !model.length;
  $('doc-status').textContent = model.length ? model.length + ' · Текст можно править на листе' : '';
}
function switchMode(mode) {
  if (current.mode === mode) return;
  current.mode = mode;
  if (mode === 'exam' && !current.exams.length) current.exams.push(newExam());
  renderForm();
  refreshDocuments();
}
function start() {
  pristineHTML = '<!doctype html>\n' + document.documentElement.outerHTML;
  initProfiles();
  $('history-mode').onclick = () => switchMode('hist');
  $('exam-mode').onclick = () => switchMode('exam');
  $('settings-open').onclick = openSettings;
  $('settings').addEventListener('close',() => {
    renderForm();
    refreshDocuments();
  });
  $('new-case').onclick = () => {
    current = newCase(current.mode);
    documentEdits = new Map();
    query = '';
    opGroups = new Map();
    renderForm(true);
    refreshDocuments();
  };
  $('sheets').addEventListener('input',event => {
    const line = event.target.closest('p[contenteditable]');
    if (!line) return;
    const id = line.closest('.sheet').dataset.id;
    if (!documentEdits.has(id)) documentEdits.set(id,new Map());
    const text = line.innerText;
    documentEdits.get(id).set(line.dataset.key,text);
    const row = model.find(doc => doc.id === id)?.rows.find(item => item.key === line.dataset.key);
    if (row) row.text = text;
  });
  $('download-word').onclick = () => {
    if (model.length) download(wordBlob(model),'МИС Local.docx');
  };
  renderForm(true);
  refreshDocuments();
}
