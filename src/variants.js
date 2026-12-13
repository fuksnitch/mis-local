const OP_VARIANTS = Object.fromEntries(["temporal","smas","platysma","blef_up","blef_trans","lipofill_eye","rhino","rhino_rib","aug","mentoplasty","co2","impl_removal","gynecomastia","abdomino","otoplasty","lipofill_face","teeth","sarpe","lipofill_glut","earlobe","scar"].map(id => [id, {}]));
function joinRu(items) {
  return items.length < 2 ? items.join("") : items.slice(0, -1).join(", ") + " и " + items.at(-1);
}
const must=(s,a,b)=>{if(!s.includes(a))console.warn("шаблон не найден:",a);return s.replace(a,b);};
Object.assign(OP_VARIANTS.blef_up,{
  opts:[{id:"pads",label:"Жировые пакеты",type:"select",def:"mc",choices:[["mc","медиальный и центральный"],["m","только медиальный"],["none","без удаления грыж"]]}],
  apply(o,v){
    const A="транссептальный доступ к жировым грыжам. Выделены раздельно медиальный, центральный пакеты - резецированы.";
    if(v.pads==="m")o.protocol=must(o.protocol,A,"транссептальный доступ к жировым грыжам. Выделен медиальный пакет - резецирован.");
    if(v.pads==="none"){o.protocol=must(o.protocol,"Выделена круговая мышца глаза, "+A,"Выделена круговая мышца глаза.");
      o.diag="Z41.1 Кожные избытки верхних век";o.local="при осмотре визуализируются избыточные мягкие ткани верхних век, избыточная кожная складка верхних век.";}
  }});
Object.assign(OP_VARIANTS.blef_trans,{
  opts:[{id:"pads",label:"Удалено грыж",type:"select",def:"3",choices:[["3","3 (медиальные, центральные, латеральные)"],["2","2 (медиальные и центральные)"]]}],
  apply(o,v){if(v.pads==="2")o.protocol=must(o.protocol,"удалены 3 грыжевых образования нижних век с обеих сторон - центральные, медиальные и латеральные жировые пакеты","удалены 2 грыжевых образования нижних век с обеих сторон - центральные и медиальные жировые пакеты");}});
Object.assign(OP_VARIANTS.platysma,{
  opts:[{id:"type",label:"Платизмопластика",type:"select",def:"lat",choices:[["lat","латеральная"],["latmed","латеральная и медиальная"]]}],
  apply(o,v){if(v.type==="latmed"){o.name="латеральная и медиальная платизмопластика";
    o.protocol="Через поперечный разрез в подподбородочной области выполнена медиальная платизмопластика: медиальные края платизмы мобилизованы и сшиты между собой. "+o.protocol;}}});
Object.assign(OP_VARIANTS.smas,{
  opts:[{id:"drain",label:"Активные дренажи",type:"check",def:true}],
  apply(o,v){if(!v.drain){o.protocol=must(o.protocol," Активные дренажи установлены подкожно.","");}}});
const RH_CHISEL=" Долотом и рашпилем удален костный горб. Произведена двусторонняя медиальная и наружная боковая остеотомии.";
const RH_PIEZO=" При помощи ультразвукового пьезо-ножа удален костный горб, произведены двусторонние медиальная и наружная боковая остеотомии.";
const TOOL_OPT={id:"tool",label:"Инструмент",type:"select",def:"piezo",choices:[["piezo","пьезо-нож (Piezotome)"],["chisel","долото и рашпиль"]]};
Object.assign(OP_VARIANTS.rhino,{
  opts:[{id:"hump",label:"Удаление горба, остеотомии",type:"check",def:true},TOOL_OPT,
    {id:"fix",label:"В полости носа",type:"select",def:"tamp",choices:[["tamp","тампонада"],["splint","сплинты"]]}],
  apply(o,v){
    const piezo=v.tool!=="chisel";
    if(piezo)o.protocol=must(o.protocol,RH_CHISEL,RH_PIEZO);
    if(!v.hump){o.protocol=must(o.protocol,(piezo?RH_PIEZO:RH_CHISEL)+" Пирамида носа выровнена и сужена.","");}
    else if(piezo)o.piezo=true;
    if(v.fix==="splint")o.protocol=must(o.protocol,"фиксирующая повязка, тампонада носа.","в полость носа установлены сплинты, фиксирующая повязка.");}});
Object.assign(OP_VARIANTS.aug,{
  opts:[{id:"acc",label:"Доступ",type:"select",def:"peri",choices:[["peri","периареолярный"],["submam","субмаммарный"]]},
    {id:"plane",label:"Расположение имплантов",type:"select",def:"sub",choices:[["sub","подмышечно"],["retro","ретромаммарно (под железу)"]]},
    {id:"drain",label:"Активные дренажи",type:"check",def:true}],
  apply(o,v){
    if(v.acc==="submam"){o.name="маммопластика с эндопротезированием молочных желез субмаммарным доступом";
      o.protocol=must(o.protocol,"произведены разрезы кожи периареолярно, при помощи радиоволнового монополярного коагулятора иссечение тканей молочных желез до фасции большой грудной мышцы","произведены разрезы кожи в области субмаммарной складки длиной до 5 см, при помощи радиоволнового монополярного коагулятора рассечение тканей до фасции большой грудной мышцы");}
    if(v.plane==="retro")o.protocol=must(o.protocol,", далее выполнена диссекция большой грудной мышцы от грудной клетки и рассечение нижней порции волокон в месте медиального ее прикрепления, сформирован карман для имплантов.",", над фасцией большой грудной мышцы ретромаммарно сформирован карман для имплантов.");
    if(!v.drain)o.protocol=must(o.protocol," В сформированное ложе через контрапертуры из подмышечной области с обеих сторон установлены активные дренажи.","");
    }});
const plurTeeth=t=>/[,;]|\sи\s/.test(t)||(t.match(/\d\.\d/g)||[]).length>1;
Object.assign(OP_VARIANTS.teeth,{
  opts:[{id:"t",label:"Зуб(ы)",type:"text",def:"3.8",ph:"3.8 или 1.8, 2.8, 3.8, 4.8"}],
  apply(o,v){const t=(v.t||"").trim()||"____";
    if(plurTeeth(t)){o.name="удаление ретинированных зубов {T}";o.diag="K01.0 Ретинированные зубы {T}";
      o.protocol=o.protocol.replace("в проекции зуба {T} Sol.","в проекции зубов {T} Sol.").replace("Линейный разрез в проекции зуба {T}","Линейные разрезы в проекции зубов {T}").replace("удален зуб {T}","удалены зубы {T}");}
    ["name","diag","protocol"].forEach(f=>{o[f]=o[f].replace(/\{T\}/g,t);});}});
const LF_ZONES=[["nlf","носогубные складки","носогубных складок",true],["chin","подбородок","подбородка",true],["malar","скуловые области","скуловых областей"],
  ["tear","носослезные борозды","носослезных борозд"],["cheek","щеки (средняя треть)","щек"],["jaw","углы нижней челюсти","углов нижней челюсти"],["lips","губы","губ"],["temple","височные области","височных областей"]];
Object.assign(OP_VARIANTS.lipofill_face,{
  opts:LF_ZONES.map(([id,label,,def])=>({id,label,type:"check",def:!!def})).concat([{id:"v",label:"Объем в каждую область",type:"select",def:"3,0",choices:[["1,0","до 1,0 мл"],["2,0","до 2,0 мл"],["3,0","до 3,0 мл"],["5,0","до 5,0 мл"]]}]),
  apply(o,v){const zs=LF_ZONES.filter(z=>v[z[0]]).map(z=>z[2]);const Z=joinRu(zs.length?zs:["____"]);
    ["name","local","diag","protocol"].forEach(f=>{o[f]=o[f].replace(/\{Z\}/g,Z);});o.protocol=o.protocol.replace("{V}",v.v);}});
Object.assign(OP_VARIANTS.lipofill_eye,{
  label:"Липофилинг век (подглазничной области)",
  opts:[{id:"lids",label:"Зона",type:"select",def:"low",choices:[["low","нижние веки (подглазничная область)"],["up","верхние веки"],["both","верхние и нижние веки"]]}],
  apply(o,v){
    if(v.lids==="up"){o.name="липофилинг верхних век";o.complaint="эстетический дискомфорт от дефицита объема мягких тканей верхних век";
      o.local="дефицит объема мягких тканей верхних век.";o.diag="Z41.1 Дефицит объема мягких тканей верхних век";
      o.protocol=must(o.protocol,"в области нижних век в объеме до 1,5 мл","в области правого и левого верхних век в объеме до 2,0 мл");}
    if(v.lids==="both"){o.name="липофилинг верхних и нижних век";o.complaint="эстетический дискомфорт от дефицита объема мягких тканей верхних век и подглазничной области";
      o.local="дефицит объема мягких тканей верхних век и подглазничной области.";o.diag="Z41.1 Дефицит объема мягких тканей верхних и нижних век";
      o.protocol=must(o.protocol,"в области нижних век в объеме до 1,5 мл","в области верхних и нижних век в объеме до 1,5 мл");}}});
Object.assign(OP_VARIANTS.temporal,{
  opts:[{id:"endo",label:"Эндоскопически",type:"check",def:false}],
  apply(o,v){if(v.endo){o.name="эндоскопический височный лифтинг";
    o.protocol=must(o.protocol,"Тупым и острым способом отсепарованы мягкие ткани вдоль височной области до наружных углов бровей.","С использованием эндоскопического оборудования тупым и острым способом отсепарованы мягкие ткани вдоль височной области до наружных углов бровей.");}}});
OP_VARIANTS.smas.opts=[{id:"tech",label:"Техника",type:"select",def:"dis",choices:[["dis","отслойка SMAS"],["plic","пликация SMAS"]]}].concat(OP_VARIANTS.smas.opts);
OP_VARIANTS.smas.apply=(apply0=>function(o,v){apply0(o,v);
  if(v.tech==="plic"){o.name="пластика мягких тканей лица с пликацией SMAS";
    o.protocol=must(o.protocol,"Отслойка SMAS, подшивание к надкостнице височной области и предушной области.","Выполнена SMAS-пликация с использованием нитей Викрил 3/0.");}})(OP_VARIANTS.smas.apply);
OP_VARIANTS.rhino.opts=OP_VARIANTS.rhino.opts.concat([{id:"rev",label:"Повторная (корректирующая)",type:"check",def:false}]);
OP_VARIANTS.rhino.apply=(apply0=>function(o,v){apply0(o,v);
  if(v.rev){o.name="повторная риносептопластика";o.local="состояние после ранее перенесенной риносептопластики, "+o.local;
    o.diag=o.diag+"; Z54.0 Состояние после риносептопластики";}})(OP_VARIANTS.rhino.apply);
Object.assign(OP_VARIANTS.co2,{
  opts:[{id:"zone",label:"Зона шлифовки",type:"select",def:"face",choices:[["face","лицо"],["faceneck","лицо и шея"],["neckdec","шея и зона декольте"],["periorb","периорбитальная область"],["eyelids","веки"],
    ["perioral","периоральная область"],["chestabd","грудь и живот"],["vag","влагалище и промежность"]]}],
  apply(o,v){const Z={face:"лица",faceneck:"лица и шеи",neckdec:"шеи и зоны декольте",periorb:"периорбитальной области",eyelids:"век",perioral:"периоральной области",
      chestabd:"кожи груди и живота",vag:"влагалища и промежности"}[v.zone];
    o.name="CO2-шлифовка "+Z;o.protocol=o.protocol.replace(/\{CO2Z\}/g,Z).replace("Кожа в области кожи","Кожа в области");o.diag="L57.4 Атрофия кожи "+Z;
    if(v.zone==="chestabd"){o.zone="body";o.diag="L90.8 Снижение тургора кожи груди и живота";o.local="снижение тургора кожи груди и живота, атрофические изменения кожи.";}
    if(v.zone==="vag"){o.zone="intim";o.diag="N89.8 Снижение тургора тканей влагалища и промежности";o.local="снижение тургора тканей влагалища и промежности.";
      o.complaint="дискомфорт от снижения тургора тканей влагалища";o.protocol="Влагалище и промежность трёхкратно обработаны водным раствором хлоргексидина. Выполнена лазерная фракционная шлифовка влагалища и промежности на аппарате ДОТ 2 smart side. Обработка Бетадин.";
      }}});
Object.assign(OP_VARIANTS.gynecomastia,{
  opts:[{id:"nm",label:"Название",type:"select",def:"corr",choices:[["corr","коррекция гинекомастии"],["mast","двусторонняя подкожная мастэктомия"]]},
    {id:"ind",label:"Показание",type:"select",def:"gyn",choices:[["gyn","гинекомастия (N62)"],["trans","транссексуализм (F64.0)"]]}],
  apply(o,v){if(v.nm==="mast"){o.name="двусторонняя подкожная мастэктомия";o.label="Подкожная мастэктомия";}
    if(v.ind==="trans"){o.diag="F64.0 Транссексуализм";o.complaint="дискомфорт от наличия молочных желез";
      o.local="молочные железы развиты по женскому типу, при пальпации определяется железистая ткань.";}}});
Object.assign(OP_VARIANTS.otoplasty,{
  opts:[{id:"side",label:"Сторона",type:"select",def:"both",choices:[["both","обе ушные раковины"],["r","правая"],["l","левая"]]}],
  apply(o,v){if(v.side==="both")return;
    const S=v.side==="r"?"правой":"левой", Sn=v.side==="r"?"правая":"левая";
    o.name="отопластика "+(v.side==="r"?"справа":"слева");
    o.protocol=o.protocol.replace(/ушных раковин/g,S+" ушной раковины");
    o.local=Sn+" ушная раковина оттопырена, противозавиток сглажен, угол между ушной раковиной и височной областью увеличен.";
    o.diag="Q17.5 Оттопыренная "+Sn+" ушная раковина";}});
Object.assign(OP_VARIANTS.earlobe,{
  opts:[{id:"side",label:"Сторона",type:"select",def:"both",choices:[["both","обе мочки"],["r","правая"],["l","левая"]]}],
  apply(o,v){if(v.side==="both")return;
    const S=v.side==="r"?"правой":"левой";
    ["name","local","diag","protocol"].forEach(f=>{o[f]=o[f].replace(/мочек ушных раковин/g,"мочки "+S+" ушной раковины");});
    o.local=o.local.replace("деформированные отверстия","деформированное отверстие");}});
Object.assign(OP_VARIANTS.mentoplasty,{
  group:"Челюстно-лицевая",label:"Ментопластика / гениопластика (остеотомия подбородка)",
  opts:[{id:"dir",label:"Вмешательство",type:"select",def:"adv",choices:[["adv","выдвижение вперед"],["red","уменьшение высоты"],["smooth","сглаживание выступа"]]},
    {id:"mm",label:"На сколько",type:"select",def:"6",choices:[["2","2 мм"],["3","3 мм"],["4","4 мм"],["5","5 мм"],["6","6 мм"],["7","7 мм"],["8","8 мм"],["10","10 мм"]]},
    {id:"nm",label:"Название",type:"select",def:"mento",choices:[["mento","ментопластика"],["genio","гениопластика"]]}],
  apply(o,v){
    o.piezo=true;
    if(v.nm==="genio")o.name="гениопластика";
    if(v.dir==="red"){o.protocol=must(o.protocol,"с выдвижением костного отдела вперед на {MM} мм","с уменьшением высоты костного фрагмента на {MM} мм со стачиванием костных краев подбородочного сегмента");
      o.local="избыточная высота подбородочного отдела нижней челюсти.";o.diag="K07.1 Аномалия развития челюстей. Избыточная высота подбородочного отдела";
      o.complaint="эстетический дискомфорт от внешнего вида подбородка";}
    if(v.dir==="smooth"){o.protocol=must(o.protocol,"проведена остеотомия подбородочного сегмента ультразвуковым пьезо-ножом с выдвижением костного отдела вперед на {MM} мм. Костный фрагмент фиксирован двумя пластинами Конмед, 8 винтов d = 2,0.","выполнено сглаживание подбородочного выступа ультразвуковым пьезо-ножом.");
      o.local="избыточная проекция подбородочного выступа нижней челюсти.";o.diag="K07.1 Аномалия развития челюстей. Деформация подбородочного отдела";
      o.complaint="эстетический дискомфорт от внешнего вида подбородка";}
    o.protocol=o.protocol.replace("{MM}",v.mm);}});
Object.assign(OP_VARIANTS.rhino_rib,{
  opts:[TOOL_OPT],
  apply(o,v){if(v.tool==="chisel")return;
    o.piezo=true;
    o.protocol=must(o.protocol,"Выполнены двусторонние латеральные и медиальные остеотомии.","При помощи ультразвукового пьезо-ножа выполнены двусторонние латеральные и медиальные остеотомии.");
    o.protocol=must(o.protocol,"Рашпилем сглажены переходы костной пирамиды.","Пьезо-ножом сглажены переходы костной пирамиды.");}});

OP_VARIANTS.impl_removal = {opts:[{"id":"acc","label":"Доступ","type":"select","def":"submam","choices":[["submam","субмаммарный"],["peri","периареолярный"]]},{"id":"pocket","label":"Расположение имплантов","type":"select","def":"sub","choices":[["sub","подмышечно"],["retro","ретромаммарно"]]},{"id":"caps","label":"Капсулэктомия","type":"check","def":true},{"id":"drain","label":"Активные дренажи","type":"check","def":true}], apply(o,v){
      o.protocol=o.protocol.replace("{ACC}",v.acc==="peri"?"разрезы кожи периареолярно":"разрезы кожи в области субмаммарной складки")
        .replace("{POCKET}",v.pocket==="retro"?"ретромаммарному":"ретропекторальному")
        .replace("{CAPS}",v.caps?"Выполнена капсулэктомия, имплантаты удалены вместе с капсулой.":"Капсула рассечена, имплантаты удалены.")
        .replace("{DRAIN}",v.drain?"Активные дренажи установлены в ложе через контрапертуры. ":"");
      if(v.caps)o.name="удаление эндопротезов молочных желез с капсулэктомией";
      o.name+=(v.pocket==="retro"?", расположенных ретромаммарно":", расположенных подмышечно");}};
OP_VARIANTS.abdomino = {opts:[{"id":"diast","label":"Ушивание диастаза прямых мышц","type":"check","def":true},{"id":"umb","label":"Транспозиция пупка","type":"check","def":true},{"id":"drain","label":"Активные дренажи","type":"check","def":true}], apply(o,v){
      o.protocol=o.protocol.replace("{DIAST}",v.diast?"Отмечается расхождение прямых мышц живота. Пупок мобилизован. Пликация апоневроза прямых мышц отдельными швами с ушиванием пупочного кольца. ":"")
        .replace("{UMB}",v.umb?"Сформировано отверстие для пупка; пупок выведен и подшит послойно. ":"")
        .replace("{DRAIN}",v.drain?"Активные дренажи установлены подкожно через контрапертуры в лобковой области. ":"");
      if(v.diast){o.name="абдоминопластика, ушивание диастаза прямых мышц живота";o.diag+="; M62.0 Диастаз прямых мышц живота";}
      if(v.umb)o.name+=", пластика пупка";}};
OP_VARIANTS.sarpe = {opts:[{"id":"mm","label":"Аппарат","type":"select","def":"14","choices":[["10","Конмет 10 мм"],["12","Конмет 12 мм"],["14","Конмет 14 мм"]]}], apply(o,v){o.protocol=o.protocol.replace("{MM}",v.mm);}};
OP_VARIANTS.lipofill_glut = {opts:[{"id":"v","label":"Объем на сторону","type":"select","def":"200","choices":[["100","100 мл"],["150","150 мл"],["200","200 мл"],["250","250 мл"],["300","300 мл"]]}], apply(o,v){o.protocol=o.protocol.replace("{V}",v.v);}};
OP_VARIANTS.scar = {opts:[{"id":"loc","label":"Локализация","type":"text","def":"","ph":"в области нижнего века справа"}], apply(o,v){const L=(v.loc||"").trim();
      ["name","complaint","local","diag","protocol"].forEach(f=>{o[f]=o[f].replace(/ ?\{LOC\}/g,L?" "+L:"");});}};
