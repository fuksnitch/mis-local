const pristineHTML="<!doctype html>\n"+document.documentElement.outerHTML;
const embeddedProfile=JSON.parse(document.getElementById("portable-profile").textContent);
const profileKey="mis-local.settings.v1"+(embeddedProfile?.scope?"."+embeddedProfile.scope:"");
const staffRoles={surgeon:"Хирург",assistant:"Ассистент",nurse:"Операционная сестра",
  anesth:"Анестезиолог",anesNurse:"Сестра-анестезист",external:"Нештатный хирург"};
const headerFields={clinic:"Название клиники",entity:"Юридическое лицо",address:"Адрес",postal:"Индекс",
  website:"Сайт",email:"Электронная почта",phone:"Телефон",ogrn:"ОГРН"};
const operationText=["group","label","name","diag","code","local","complaint","protocol","position","finish","harvest","tail","zone"];
const operationFlags=["big","implant","dress","shared","low","bandage","abdomen","long"];
const shorten=value=>typeof value==="string"?value:"";
const list=value=>Array.isArray(value)?value:[];
const idValid=id=>/^[a-z][a-z0-9_]{0,70}$/.test(id)&&!["external","constructor","prototype"].includes(id);
const uid=()=>"u"+Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(16)).join("");
function readRecommendation(set){
  return {
    id:typeof set.id==="string"&&idValid(set.id)?set.id:uid(),
    label:shorten(set.label),
    items:list(set.items).map(item=>({
      id:typeof item?.id==="string"&&idValid(item.id)?item.id:uid(),
      text:typeof item==="string"?item:shorten(item?.text)
    })),
    ops:list(set.ops)
  };
}
const starterRecommendationsVersion=1;
const starterRecommendationRows=[
  [
    "korn",
    "Корнерегель",
    "Корнерегель, глазной гель, на нижнюю конъюнктиву, 1 р/д на ночь – 7 дней;"
  ],
  [
    "dexpant",
    "Декспантенол, глазной гель",
    "Декспантенол 5%, глазной гель, на обл. нижней конъюнктивы 1 р/д на ночь – 7 дней;"
  ],
  [
    "lymph",
    "Лимфомиозот",
    "Лимфомиозот, раствор для приема внутрь, по 20 капель в ½ стакана воды, 3 раза в день перед едой – 10-14 дней;"
  ],
  [
    "dexa",
    "Дексаметазон 8 мг",
    "Дексаметазон 8 мг, уколы или таблетки: в уколах 2 амп. внутримышечно без разведения 1 р/д утром; или в таблетках – по 8 таб. утром и 8 таб. в обед – 3-5 дней;"
  ],
  [
    "omep",
    "Омепразол (защита желудка)",
    "Омепразол (или Пантопразол) 20 мг по 1 капсуле утром натощак (за 30 мин до еды) – на весь период приема Кетанова и Дексаметазона (защита желудка);"
  ],
  [
    "detra",
    "Детралекс",
    "Детралекс 1000 мг, таблетки, курс 1 месяц: первые 2 недели – 2 таблетки в день, вторые 2 недели – 1 таблетка в день;"
  ],
  [
    "miramNose",
    "Мирамистин в нос",
    "Мирамистин, раствор для наружного и местного применения, по 2 впрыска в каждую половину носа 2 раза в день – 10-14 дней;"
  ],
  [
    "bepNose",
    "Бепантен, мазь в нос",
    "Бепантен, мазь, в нос 2 раза в день – 14 дней;"
  ],
  [
    "nasonex",
    "Назонекс",
    "Назонекс, спрей назальный, по 2 впрыска в каждую половину носа 2 р/д – 14 дней;"
  ],
  [
    "cold",
    "Холод местно",
    "Холод местно 10 минут каждый час (кроме ночного времени) в проекции области операции – первые 2 дня;"
  ],
  [
    "linex",
    "Линекс-Форте (с антибиотиком)",
    "Линекс-Форте, капсулы, по 2 капс. 3 р/д – 7 дней;"
  ],
  [
    "diet",
    "Щадящая диета",
    "Диета с ограничением горячей пищи, исключить твердые, острые, большие куски пищи – 2 недели;"
  ],
  [
    "mouth",
    "Гигиена полости рта",
    "Гигиена полости рта, аккуратная чистка зубов в проекции оперированной области;"
  ],
  [
    "lpg",
    "LPG-массаж через 3 недели",
    "LPG-массаж 10 сеансов – не раньше, чем через 3 недели после операции;"
  ],
  [
    "sun",
    "Солнцезащитный крем – 3 мес.",
    "Избегать пребывания на солнце, использовать солнцезащитный крем и солнцезащитные очки – 3 месяца;"
  ],
  [
    "alco",
    "Без алкоголя и курения – 7 дней",
    "Исключить употребление спиртного, курение – 7 дней;"
  ],
  [
    "sutures",
    "Явка на снятие швов (дата)",
    "Явка на снятие швов – ________ по предварительной записи;"
  ]
];
function starterRecommendations(existing=[]){
  const normalize=text=>text.trim().replace(/\s+/g," ").toLowerCase();
  const ids=new Set(existing.map(set=>set.id));
  const texts=new Set(existing.flatMap(set=>set.items.map(item=>normalize(item.text))));
  return starterRecommendationRows.flatMap(([key,label,text])=>{
    const id="starter_"+key.toLowerCase();
    if(ids.has(id)||texts.has(normalize(text)))return [];
    return [{id,label,items:[{id:id+"_line",text}],ops:[]}];
  });
}
function defaultProfile(){
  return {header:{lines:[],logo:""},staff:[],groups:[...START_GROUPS],
    operations:structuredClone(START_OPS),recommendations:starterRecommendations(),starterRecommendationsVersion};
}
function readProfile(input){
  const header=input?.header||{};
  const groups=[...new Set(list(input?.groups).map(shorten).map(s=>s.trim()).filter(Boolean))];
  const operations=Object.create(null);
  for(const [key,op] of Object.entries(input?.operations||{})){
    if(!idValid(key)||!op||!groups.includes(op.group))continue;
    operations[key]={...Object.fromEntries(operationText.map(field=>[field,shorten(op[field])])),
      ...Object.fromEntries(operationFlags.map(field=>[field,op[field]===true])),dur:Math.max(1,Math.min(1440,Number(op.dur)||40))};
  }
  const staff=list(input?.staff).filter(p=>p&&Object.hasOwn(staffRoles,p.role)).map(p=>({
    id:idValid(p.id)?p.id:uid(), role:p.role,name:shorten(p.name),position:shorten(p.position),phone:shorten(p.phone)
  }));
  const recommendations=list(input?.recommendations).filter(Boolean).map(r=>({
    ...readRecommendation(r),
    ops:list(r.ops).filter(key=>Object.hasOwn(operations,key))
  }));
  if(input?.starterRecommendationsVersion!==starterRecommendationsVersion){
    recommendations.push(...starterRecommendations(recommendations));
  }
  const logo=shorten(header.logo);
  return {header:{...Object.fromEntries(Object.keys(headerFields).map(key=>[key,shorten(header[key])])),
    lines:list(header.lines).map(shorten),logo:logo.length<800000&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)?logo:""},
    groups,operations,staff,recommendations,starterRecommendationsVersion};
}
let profile;
try{
  const stored=JSON.parse(localStorage.getItem(profileKey)||"null")||embeddedProfile?.profile;
  profile=stored?readProfile(stored):defaultProfile();
}catch{
  profile=embeddedProfile?.profile?readProfile(embeddedProfile.profile):defaultProfile();
}
let OPS=profile.operations;

function element(tag,text="",className=""){
  const node=document.createElement(tag);
  node.textContent=text;
  node.className=className;
  return node;
}
function container(className,...children){
  const box=element("div","",className);
  box.append(...children.filter(Boolean));
  return box;
}
function action(text,run,className="ghost"){
  const button=element("button",text,className);
  button.type="button";
  button.addEventListener("click",run);
  return button;
}
function field(label,value,change,type="text",event="input"){
  const wrap=element("label","","fld pref-field");
  const input=element(type==="textarea"?"textarea":"input");
  if(type!=="textarea")input.type=type;
  input.autocomplete="off";
  input.value=value??"";
  input.addEventListener(event,()=>change(input.value));
  wrap.append(element("span",label),input);
  return wrap;
}
function selectField(label,value,options,change){
  const wrap=element("label","","fld pref-field");
  const select=element("select");
  options.forEach(([value,text])=>{
    const option=element("option",text);
    option.value=value;
    select.append(option);
  });
  select.value=value||"";
  select.addEventListener("change",()=>change(select.value));
  wrap.append(element("span",label),select);
  return wrap;
}
function toggleField(label,value,change){
  const wrap=element("label","","optchk"), checkbox=element("input");
  checkbox.type="checkbox";
  checkbox.checked=!!value;
  checkbox.addEventListener("change",()=>change(checkbox.checked));
  wrap.append(checkbox,document.createTextNode(label));
  return wrap;
}
function panel(title,body,open=false){
  const details=element("details","","sec pref-section");
  details.open=open;
  details.append(element("summary",title),body);
  return details;
}
function fileField(label,accept,read){
  const wrap=element("label","","fld pref-field"), input=element("input");
  input.type="file";
  input.accept=accept;
  input.addEventListener("change",async()=>{
    if(!input.files[0])return;
    try{await read(input.files[0]);}
    catch(error){toast(error.message,"warn");}
    input.value="";
  });
  wrap.append(element("span",label),input);
  return wrap;
}
function saveProfile(){
  try{localStorage.setItem(profileKey,JSON.stringify(profile));}
  catch{toast("Хранилище браузера недоступно. Скачайте настройки JSON.","warn");}
}
function downloadFile(text,type,name){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const anchor=element("a");
  anchor.href=url;
  anchor.download=name;
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function profileHeaderLines(){
  const h=profile.header;
  return [...h.lines,h.clinic,h.entity,[h.postal,h.address].filter(Boolean).join(", "),
    [h.website,h.email,h.phone].filter(Boolean).join(" · ")].map(shorten).filter(line=>line.trim());
}
function refreshProfile(){
  OPS=profile.operations;
  for(const key of [...operationQueue])if(key!=="external"&&!Object.hasOwn(OPS,key))removeFromQueue(key);
  renderCatalog();
  $("opFilter").dispatchEvent(new Event("input"));
  renderOpts();
  renderOps2();
  refreshStaff();
  renderRecommendations();
  generate();
}
function refreshStaff(){
  document.querySelectorAll("select[data-role]").forEach(select=>{
    const selected=select.value;
    const manual=element("option","Ручной ввод");
    manual.value="";
    select.replaceChildren(manual);
    for(const item of profile.staff){
      if(!item.name||(item.role!==select.dataset.role&&!(select.dataset.role==="external"&&item.role==="surgeon")))continue;
      const option=element("option",item.name);
      option.value=item.id;
      select.append(option);
    }
    if(Array.from(select.options).some(option=>option.value===selected))select.value=selected;
    document.getElementById(select.dataset.for).hidden=false;
  });
}
function wireStaff(){
  document.querySelectorAll("select[data-role]").forEach(select=>select.addEventListener("change",()=>{
    const item=profile.staff.find(person=>person.id===select.value);
    const destination=$(select.dataset.for);
    destination.value=item?.name||"";
    const suffix=destination.id==="doctor2"?"2":"";
    if(destination.id==="doctor"||destination.id==="doctor2"){
      $("position"+suffix).value=item?.position||"";
      $("phone"+suffix).value=item?.phone||"";
    }else if(destination.id==="extName"){
      $("extPos").value=item?.position||"";
      $("extPhone").value=item?.phone||"";
    }
    if(!item)destination.focus();
    schedule();
  }));
}
const themeChoices=document.querySelector("#settingsPop .themes");
let settingsView="header";
const settingsTabs={header:"Создать шапку",staff:"Бригада",operations:"Библиотека операций",
  recommendations:"Библиотека назначений",export:"Импорт и экспорт"};
function showSettings(view=settingsView){
  settingsView=view;
  renderSettings();
  const dialog=$("personal-dialog");
  if(!dialog.open)dialog.showModal();
}
function renderSettings(){
  const host=$("personal-dialog");
  const heading=element("h2",settingsTabs[settingsView]);
  const tabs=container("quick",...Object.entries(settingsTabs).map(([key,label])=>
    action(label,()=>showSettings(key),"qchip"+(key===settingsView?" on":""))));
  const view={header:editHeader,staff:editStaff,operations:editLibrary,recommendations:editRecommendations,export:editExport}[settingsView];
  host.replaceChildren(container("prefs-title",heading,action("Закрыть",()=>host.close())),themeChoices,tabs,view());
}
function editHeader(){
  const h=profile.header;
  const update=()=>{saveProfile();generate();};
  const lines=h.lines.map((line,i)=>{
    const move=by=>{
      [h.lines[i],h.lines[i+by]]=[h.lines[i+by],h.lines[i]];
      update();renderSettings();
    };
    const up=action("↑",()=>move(-1)), down=action("↓",()=>move(1));
    up.disabled=i===0;down.disabled=i===h.lines.length-1;
    return container("prefs-line",field("Строка "+(i+1),line,value=>{h.lines[i]=value;update();}),
      container("prefs-actions",up,down,action("Убрать",()=>{h.lines.splice(i,1);update();renderSettings();})));
  });
  const paste=field("Вставить шапку из Word","",()=>{},"textarea");
  const logo=element("img","","clinic-logo");
  logo.alt="Логотип";
  if(h.logo)logo.src=h.logo;
  return container("prefs-stack",...lines,paste,container("quick",
    action("Добавить вставленные строки",()=>{
      const text=paste.querySelector("textarea").value.trimEnd();
      if(text){h.lines.push(...text.split(/\r?\n/));update();renderSettings();}
    }),
    action("Добавить строку",()=>{h.lines.push("");saveProfile();renderSettings();})),
    container("row2",...Object.entries(headerFields).map(([key,label])=>field(label,h[key],value=>{h[key]=value;update();}))),
    fileField("Логотип (PNG или JPEG до 550 КБ)","image/png,image/jpeg",async file=>{
      if(!["image/png","image/jpeg"].includes(file.type)||file.size>550000)throw Error("Выберите PNG или JPEG до 550 КБ");
      const url=await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);
      });
      const image=new Image();image.src=url;
      try{await image.decode();}catch{throw Error("Изображение не удалось открыть");}
      h.logo=url;update();renderSettings();
    }),
    h.logo&&container("quick",logo,action("Убрать логотип",()=>{h.logo="";update();renderSettings();})));
}
function editStaff(){
  return container("prefs-stack",...profile.staff.map(item=>panel(item.name||"Новый сотрудник",
    container("sec-body prefs-stack",selectField("Роль",item.role,Object.entries(staffRoles),value=>{item.role=value;saveProfile();}),
      ...Object.entries({name:"ФИО",position:"Должность",phone:"Телефон"}).map(([key,label])=>
        field(label,item[key],value=>{item[key]=value;saveProfile();})),
      action("Удалить сотрудника",()=>{profile.staff=profile.staff.filter(person=>person!==item);saveProfile();renderSettings();})),!item.name)),
    action("Добавить сотрудника",()=>{profile.staff.push({id:uid(),role:"surgeon",name:"",position:"",phone:""});saveProfile();renderSettings();}));
}
function editLibrary(){
  const groups=profile.groups.map(group=>{
    const name=field("Название группы",group,value=>{
      const renamed=value.trim();
      if(!renamed||profile.groups.includes(renamed))return;
      profile.groups[profile.groups.indexOf(group)]=renamed;
      Object.values(OPS).filter(op=>op.group===group).forEach(op=>op.group=renamed);
      saveProfile();renderSettings();
      openLibraryGroup(renamed);
    },"text","change");
    const operations=Object.entries(OPS).filter(([,op])=>op.group===group).map(([key,op])=>{
      const edit=(prop,label,type="text")=>field(label,op[prop],value=>{op[prop]=value;saveProfile();},type);
      return panel(op.label||"Новая операция",container("sec-body prefs-stack",
        selectField("Группа",op.group,profile.groups.map(g=>[g,g]),value=>{op.group=value;saveProfile();renderSettings();openLibraryGroup(value);}),
        edit("label","Название в каталоге"),edit("name","Название в документе"),
        edit("diag","Диагноз и код МКБ","textarea"),edit("code","Код вмешательства"),
        edit("local","Локальный статус","textarea"),edit("complaint","Жалобы","textarea"),
        edit("position","Положение пациента"),edit("protocol","Этап протокола с местным завершением","textarea"),
        edit("finish","Повязка этапа","textarea"),
        toggleField("Повязка может быть общей для этапов лица",op.shared,value=>{op.shared=value;saveProfile();}),
        action("Удалить операцию",()=>{removeOperation(key);saveProfile();renderSettings();openLibraryGroup(group);})
      ),!op.label);
    });
    const section=panel(group,container("sec-body prefs-stack",name,...operations,container("quick",
      action("Добавить операцию",()=>{
        OPS[uid()]={group,label:"",name:"",diag:"",code:"",local:"",protocol:"",dur:40};
        saveProfile();renderSettings();openLibraryGroup(group);
      }),
      action("Удалить группу",()=>{
        if(!confirm("Удалить группу и все её операции?"))return;
        Object.keys(OPS).filter(key=>OPS[key].group===group).forEach(removeOperation);
        profile.groups=profile.groups.filter(x=>x!==group);
        saveProfile();renderSettings();
      })
    )));
    section.dataset.group=group;
    return section;
  });
  const groupName=field("Название новой группы","",()=>{});
  return container("prefs-stack",...groups,groupName,action("Добавить группу",()=>{
    const name=groupName.querySelector("input").value.trim();
    if(name&&!profile.groups.includes(name)){
      profile.groups.push(name);saveProfile();renderSettings();openLibraryGroup(name);
    }
  }));
}
function openLibraryGroup(group){
  const section=[...$("personal-dialog").querySelectorAll("[data-group]")].find(el=>el.dataset.group===group);
  if(section)section.open=true;
}
function removeOperation(key){
  delete OPS[key];
  removeFromQueue(key);
  profile.recommendations.forEach(r=>{r.ops=r.ops.filter(id=>id!==key);});
}
function editRecommendations(){
  const cards=profile.recommendations.map(item=>{
    const rows=container("prefs-stack");
    function renderRows(){
      rows.replaceChildren(...item.items.map((entry,i)=>{
        const label="Строка "+(i+1);
        return container("recrow case-rec",
          field(label,entry.text,value=>{entry.text=value;saveProfile();},"textarea"),
          action("Убрать строку",()=>{
            item.items.splice(i,1);
            saveProfile();
            renderRows();
          })
        );
      }));
    }
    renderRows();
    const bindings=profile.groups.map(group=>{
      const choices=Object.entries(OPS).filter(([,op])=>op.group===group).map(([key,op])=>
        toggleField(op.label,item.ops.includes(key),value=>{
          item.ops=value?[...item.ops,key]:item.ops.filter(id=>id!==key);
          saveProfile();
        }));
      return panel(group,container("sec-body prefs-stack",...choices));
    });
    return panel(item.label||"Новый набор",container("sec-body prefs-stack",
      field("Название",item.label,value=>{item.label=value;saveProfile();}),
      rows,
      action("Добавить строку",()=>{
        item.items.push({id:uid(),text:""});
        saveProfile();
        renderRows();
        rows.lastElementChild.querySelector("textarea").focus();
      }),
      panel("Привязать к операциям",container("sec-body",...bindings)),
      action("Удалить набор",()=>{
        profile.recommendations=profile.recommendations.filter(r=>r!==item);
        saveProfile();renderSettings();
      })
    ),!item.label);
  });
  return container("prefs-stack",...cards,action("Добавить набор",()=>{
    profile.recommendations.push({id:uid(),label:"",items:[],ops:[]});
    saveProfile();renderSettings();
  }));
}
function editExport(){
  let stripPhones=false;
  return container("prefs-stack",
    fileField("Импорт настроек из JSON",".json,application/json",async file=>{
      if(file.size>5000000)throw Error("Файл настроек слишком большой");
      const data=JSON.parse(await file.text());
      if(data?.version!==1||!Array.isArray(data.profile?.groups)||!data.profile?.operations)throw Error("Формат настроек не поддерживается");
      profile=readProfile(data.profile);saveProfile();refreshProfile();renderSettings();
    }),
    action("Экспорт настроек JSON",()=>downloadFile(JSON.stringify({version:1,profile:readProfile(profile)},null,2),"application/json","МИС Local настройки.json")),
    toggleField("Убрать телефоны бригады из HTML",stripPhones,value=>{stripPhones=value;}),
    action("Скачать мой конструктор",()=>{
      const portable=readProfile(profile);
      if(stripPhones)portable.staff.forEach(person=>{person.phone="";});
      const payload=JSON.stringify({scope:uid(),profile:portable}).replaceAll("<","\\u003c");
      const html=pristineHTML.replace(/(<script type="application\/json" id="portable-profile">)[\s\S]*?(<\/script>)/,
        (_,start,end)=>start+payload+end);
      downloadFile(html,"text/html;charset=utf-8","МИС Local.html");
    })
  );
}
