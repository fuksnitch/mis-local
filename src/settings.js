const PROFILE_VERSION = 1;
let storeKey;
let profiles;
let storageProblem = '';
let settingsTab = 'header';

const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const array = value => Array.isArray(value) ? value : [];
const string = value => typeof value === 'string' ? value : '';
const propertyStrings = (source,keys) => Object.fromEntries(keys.map(key => [key,string(source[key])]));
function cleanLogo(value) {
  const data = string(value);
  return data.length <= 800000 && /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(data) ? data : '';
}
function starterProfile(name='Мой профиль') {
  return {id:uid(), name, header:{lines:[],ogrn:'',logo:''}, staff:[], groups:[...START_GROUPS],
    operations:structuredClone(START_OPERATIONS), sets:[]};
}
function cleanProfile(value) {
  const data = object(value);
  const header = object(data.header);
  const profile = {
    id:string(data.id) || uid(), name:string(data.name) || 'Мой профиль',
    header:{lines:array(header.lines).filter(x => typeof x === 'string'),ogrn:string(header.ogrn),logo:cleanLogo(header.logo)},
    staff:array(data.staff).map(object).filter(x => Object.hasOwn(ROLES,x.role)).map(x => ({
      ...propertyStrings(x,['name','position','phone','role']), id:string(x.id) || uid()
    })),
    groups:unique(array(data.groups).filter(x => typeof x === 'string')),
    operations:[], sets:[]
  };
  const seen = new Set();
  for (const item of array(data.operations).map(object)) {
    if (!item.id || typeof item.id !== 'string' || item.id === '@external' || seen.has(item.id) || !profile.groups.includes(item.group)) continue;
    seen.add(item.id);
    profile.operations.push({
      ...propertyStrings(item,['id','group','label','name','code','zone','complaint','local','diagnosis','position','stage','harvest','final']),
      duration:Math.max(0,Math.min(1440,Number(item.duration) || 0)), overnight:item.overnight === true,
      implants:item.implants === true, prep:item.prep === true, harvestPrep:item.harvestPrep === true,
      shared:item.shared === 'face-compression' ? item.shared : ''
    });
  }
  const setIds = new Set();
  for (const set of array(data.sets).map(object)) {
    const id = string(set.id) || uid();
    if (setIds.has(id)) continue;
    setIds.add(id);
    profile.sets.push({id,name:string(set.name),items:unique(array(set.items).filter(x => typeof x === 'string')),
      operations:unique(array(set.operations).filter(x => seen.has(x)))});
  }
  return profile;
}
function initProfiles() {
  const embedded = JSON.parse($('embedded-profile').textContent);
  storeKey = 'mis-local.profiles.v1' + (embedded?.scope ? '.' + embedded.scope : '');
  try {
    const previous = JSON.parse(localStorage.getItem(storeKey) || 'null');
    profiles = array(previous?.profiles).map(cleanProfile);
    profile = profiles.find(p => p.id === previous?.active);
  } catch {
    storageProblem = 'Хранилище браузера недоступно. Скачайте профиль, чтобы сохранить настройки.';
  }
  if (!profiles?.length) profiles = [embedded?.profile ? cleanProfile(embedded.profile) : starterProfile()];
  profile ||= profiles[0];
}
function saveProfiles() {
  try {
    localStorage.setItem(storeKey,JSON.stringify({active:profile.id,profiles}));
    storageProblem = '';
  } catch {
    storageProblem = 'Хранилище браузера недоступно. Скачайте профиль, чтобы сохранить настройки.';
  }
  const status = $('settings-status');
  if (status) status.textContent = storageProblem || 'Профиль сохранён в браузере';
}
function switchProfile(next) {
  profile = next;
  current.queue = current.queue.filter(id => id === '@external' || profile.operations.some(op => op.id === id));
  for (const doctor of Object.values(current.team)) {
    if (doctor.id) Object.assign(doctor,{id:'',name:'',position:'',phone:''});
  }
  opGroups.clear();
  saveProfiles();
  renderForm();
  refreshDocuments();
  renderSettings();
}
function importedFile(label,accept,load) {
  const file = node('input');
  file.type = 'file';
  file.accept = accept;
  file.addEventListener('change',async () => {
    if (!file.files[0]) return;
    try { await load(file.files[0]); }
    catch (error) { $('settings-status').textContent = error.message; }
    file.value = '';
  });
  const field = node('label','field');
  field.append(node('span','',label),file);
  return field;
}
function openSettings() {
  renderSettings();
  $('settings').showModal();
}
function settingsField(record,key,label,type='text',opts={}) {
  return input(label,record[key],value => {
    record[key] = type === 'number' ? Math.max(0,Math.min(1440,Number(value) || 0)) : value;
    saveProfiles();
    if (opts.change) opts.change();
    refreshDocuments();
  },type,opts);
}
function renderSettings() {
  const dialog = $('settings');
  const heading = node('h2','','Персональные настройки');
  heading.id = 'settings-title';
  dialog.setAttribute('aria-labelledby',heading.id);
  const title = box('dialog-title',heading,button('Закрыть',() => dialog.close()));
  const controls = box('grid',
    input('Профиль',profile.id,id => switchProfile(profiles.find(p => p.id === id)),'select',{
      choices:profiles.map(p => [p.id,p.name])
    }),
    settingsField(profile,'name','Название профиля','text',{commit:true,change:renderSettings})
  );
  const add = button('Новый профиль',() => {
    const next = starterProfile('Профиль ' + (profiles.length+1));
    profiles.push(next);
    switchProfile(next);
  });
  const status = node('p','hint',storageProblem);
  status.id = 'settings-status';
  status.setAttribute('role','status');
  const titles = {header:'Шапка',staff:'Бригада',library:'Библиотека',sets:'Наборы назначений',export:'Импорт и экспорт'};
  const tabs = Object.entries(titles).map(([id,label]) => {
    const el = button(label,() => { settingsTab = id; renderSettings(); });
    el.setAttribute('aria-pressed',settingsTab === id);
    return el;
  });
  const body = {
    header:settingsHeader,staff:settingsStaff,library:settingsLibrary,sets:settingsSets,export:settingsExport
  }[settingsTab]();
  dialog.replaceChildren(title,controls,box('actions',add),box('settings-panel stack',box('actions',...tabs),status,body));
}
function settingsHeader() {
  const h = profile.header;
  const lines = h.lines.map((line,i) => {
    const move = delta => {
      [h.lines[i],h.lines[i+delta]] = [h.lines[i+delta],h.lines[i]];
      saveProfiles();
      refreshDocuments();
      renderSettings();
    };
    const up = button('Вверх',() => move(-1));
    const down = button('Вниз',() => move(1));
    up.disabled = i === 0;
    down.disabled = i === h.lines.length-1;
    return box('stack',settingsField(h.lines,i,'Строка ' + (i+1)),box('actions',up,down,button('Убрать строку',() => {
      h.lines.splice(i,1);
      saveProfiles();
      refreshDocuments();
      renderSettings();
    })));
  });
  const paste = input('Вставить строки из Word','',() => {},'textarea',{placeholder:'Скопируйте шапку и вставьте сюда'});
  const append = button('Добавить вставленные строки',() => {
    const field = paste.querySelector('textarea');
    if (!field.value) return;
    h.lines.push(...field.value.replace(/\r/g,'').trimEnd().split('\n'));
    saveProfiles();
    refreshDocuments();
    renderSettings();
  });
  const logo = node('img','logo-preview');
  logo.alt = 'Логотип';
  if (h.logo) logo.src = h.logo;
  return box('stack',...lines,box('actions',button('Добавить строку',() => { h.lines.push(''); saveProfiles(); renderSettings(); })),
    paste,append,settingsField(h,'ogrn','ОГРН'),
    importedFile('Загрузить логотип (PNG или JPEG до 550 КБ)','image/png,image/jpeg',async file => {
      if (!['image/png','image/jpeg'].includes(file.type) || file.size > 550000) throw new Error('Выберите PNG или JPEG до 550 КБ.');
      const data = await new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Файл не удалось прочитать.'));
        reader.readAsDataURL(file);
      });
      const img = new Image();
      img.src = data;
      try { await img.decode(); } catch { throw new Error('Изображение не удалось открыть.'); }
      h.logo = data;
      saveProfiles();
      refreshDocuments();
      renderSettings();
    }),
    h.logo && box('actions',logo,button('Убрать логотип',() => {
      h.logo = '';
      saveProfiles();
      refreshDocuments();
      renderSettings();
    }))
  );
}
function settingsStaff() {
  const cards = profile.staff.map(person => details(person.name || 'Новый сотрудник',box('case-body stack',
    settingsField(person,'name','ФИО'),
    settingsField(person,'role','Роль','select',{choices:Object.entries(ROLES)}),
    settingsField(person,'position','Должность'),settingsField(person,'phone','Телефон'),
    button('Удалить сотрудника',() => {
      profile.staff = profile.staff.filter(p => p !== person);
      saveProfiles();
      renderSettings();
    })
  ),'case-card',!person.name));
  return box('stack',...cards,button('Добавить сотрудника',() => {
    profile.staff.push({id:uid(),name:'',role:'surgeon',position:'',phone:''});
    saveProfiles();
    renderSettings();
  }));
}
function libraryUpdated() {
  saveProfiles();
  renderOperations();
  renderPrescriptions();
  refreshDocuments();
}
function settingsLibrary() {
  const entries = profile.groups.map(group => {
    const groupName = input('Название группы',group,value => {
      const name = value.trim();
      if (!name || name === group || profile.groups.includes(name)) {
        groupName.querySelector('input').value = group;
        return;
      }
      profile.groups[profile.groups.indexOf(group)] = name;
      for (const op of profile.operations) if (op.group === group) op.group = name;
      libraryUpdated();
      renderSettings();
    },'text',{commit:true});
    const cards = profile.operations.filter(o => o.group === group).map(operation => {
      const field = (key,label,type,opts) => settingsField(operation,key,label,type,{...opts,commit:true,change:libraryUpdated});
      return details(operation.label || 'Новая операция',box('case-body stack',
        field('label','Название в каталоге'),field('name','Название в документе'),field('code','Код вмешательства'),
        field('diagnosis','Диагноз и код МКБ','textarea'),field('complaint','Жалобы','textarea'),field('local','Локальный статус','textarea'),
        field('duration','Расчётная продолжительность, мин','number',{min:0,max:1440}),
        field('group','Группа','select',{choices:profile.groups.map(g => [g,g])}),
        check('Трёхкратная подготовка поля в общей вводной',operation.prep,on => { operation.prep = on; libraryUpdated(); }),
        check('Предлагать ночёвку',operation.overnight,on => { operation.overnight = on; libraryUpdated(); }),
        check('Поля эндопротезов',operation.implants,on => { operation.implants = on; libraryUpdated(); }),
        field('position','Положение на операционном столе','textarea'),
        field('stage','Этап протокола, включая локальное закрытие','textarea'),
        field('final','Повязка этапа','textarea'),
        check('Можно объединять повязку с другими этапами лица',operation.shared,value => {
          operation.shared = value ? 'face-compression' : '';
          libraryUpdated();
        }),
        button('Удалить операцию',() => {
          if (!window.confirm('Удалить операцию из этого профиля?')) return;
          profile.operations = profile.operations.filter(x => x !== operation);
          profile.sets.forEach(set => { set.operations = set.operations.filter(id => id !== operation.id); });
          current.queue = current.queue.filter(id => id !== operation.id);
          libraryUpdated();
          renderSettings();
        })
      ),'case-card',!operation.label);
    });
    return details(group,box('case-body stack',groupName,...cards,box('actions',
      button('Добавить операцию',() => {
        profile.operations.push({id:uid(),group,label:'',name:'',code:'',diagnosis:'',complaint:'',local:'',duration:0,
          zone:'',implants:false,overnight:false,prep:false,position:'',stage:'',harvest:'',final:'',shared:''});
        libraryUpdated();
        renderSettings();
        [...$('settings').querySelectorAll('details')].find(el => el.firstChild.textContent === group).open = true;
      }),
      button('Удалить группу',() => {
        if (!window.confirm('Удалить группу и её операции из этого профиля?')) return;
        const ids = new Set(profile.operations.filter(op => op.group === group).map(op => op.id));
        profile.operations = profile.operations.filter(op => !ids.has(op.id));
        profile.groups = profile.groups.filter(name => name !== group);
        profile.sets.forEach(set => { set.operations = set.operations.filter(id => !ids.has(id)); });
        current.queue = current.queue.filter(id => !ids.has(id));
        libraryUpdated();
        renderSettings();
      })
    )));
  });
  const newName = input('Название новой группы','',() => {},'text');
  return box('stack',...entries,newName,button('Добавить группу',() => {
    const name = str(newName.querySelector('input').value);
    if (name && !profile.groups.includes(name)) {
      profile.groups.push(name);
      libraryUpdated();
      renderSettings();
    }
  }));
}
function settingsSets() {
  const cards = profile.sets.map(set => {
    const entries = input('Тексты назначений, по одному на строку',set.items.join('\n'),value => {
      set.items = unique(value.split('\n'));
      saveProfiles();
      renderPrescriptions();
    },'textarea');
    const bindings = profile.groups.map(group => details(group,box('case-body stack',
      ...profile.operations.filter(op => op.group === group).map(op => check(op.label,set.operations.includes(op.id),on => {
        if (on) set.operations.push(op.id);
        else set.operations = set.operations.filter(id => id !== op.id);
        saveProfiles();
        renderPrescriptions();
      }))
    )));
    return details(set.name || 'Новый набор',box('case-body stack',settingsField(set,'name','Название набора','text',{change:renderPrescriptions}),entries,
      node('h4','','Привязать к операциям'),...bindings,
      button('Удалить набор',() => {
        profile.sets = profile.sets.filter(x => x !== set);
        saveProfiles();
        renderPrescriptions();
        renderSettings();
      })
    ),'case-card',!set.name);
  });
  return box('stack',...cards,button('Добавить набор',() => {
    profile.sets.push({id:uid(),name:'',items:[],operations:[]});
    saveProfiles();
    renderSettings();
  }));
}
function settingsExport() {
  let omitContacts = true;
  return box('stack',
    importedFile('Импорт профиля из JSON','application/json,.json',async file => {
      if (file.size > 5_000_000) throw new Error('Файл профиля слишком большой.');
      let data;
      try { data = JSON.parse(await file.text()); } catch { throw new Error('Не удалось прочитать JSON профиля.'); }
      if (data?.version !== PROFILE_VERSION || !Array.isArray(data.profile?.operations) || !Array.isArray(data.profile?.groups)) {
        throw new Error('Формат профиля не поддерживается.');
      }
      const imported = cleanProfile(data.profile);
      imported.id = uid();
      profiles.push(imported);
      switchProfile(imported);
    }),
    button('Экспорт профиля (JSON)',() => download(new Blob([JSON.stringify({version:PROFILE_VERSION,profile:cleanProfile(profile)},null,2)],
      {type:'application/json'}),'МИС Local профиль.json')),
    check('Убрать телефоны бригады из HTML',omitContacts,on => { omitContacts = on; }),
    button('Скачать мой конструктор',() => {
      const portable = cleanProfile(profile);
      if (omitContacts) portable.staff.forEach(person => { person.phone = ''; });
      const embedded = JSON.stringify({scope:uid(),profile:portable}).replaceAll('<','\\u003c');
      const content = pristineHTML.replace(/(<script type="application\/json" id="embedded-profile">)[\s\S]*?(<\/script>)/,
        (_,start,end) => start + embedded + end);
      download(new Blob([content],{type:'text/html;charset=utf-8'}),'МИС Local.html');
    },'primary')
  );
}
