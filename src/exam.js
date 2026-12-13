let mode="hist";                 /* при запуске всегда «История болезни» */
let exams=[], exSeq=0;
const EX_FIELDS=["compl","morbi","local","dx","done","rec","concl"];
const EX_LABEL={compl:"Жалобы",morbi:"Анамнез заболевания",local:"Локальный статус",dx:"Осложнения основного",done:"Выполнено",rec:"Рекомендовано",concl:"Заключение"};
const gx=(t,c)=>String(t).replace(/\{([^|{}]*)\|([^|{}]*)\}/g,(m,f,mm)=>c.sex==="m"?mm:f);
const isoDate=d=>localISO(d);
const exD=s=>s?new Date(s+"T00:00:00"):null;
function nowHM(){const d=new Date(),m=Math.floor((d.getHours()*60+d.getMinutes())/5)*5;return minToHM(m);}
function newExam(){
  const ex={id:++exSeq,type:"plan",date:isoDate(new Date()),time:nowHM(),zone:"",area:"",side:"both",
    sel:{},cus:{},more:{},vit:{T:"36,6",HR:"76",BP:"120/70"},next:{on:false,date:"",time:"10:00"},prevLine:true,open:true};
  EX_FIELDS.forEach(f=>{ex.sel[f]=[];ex.cus[f]=[];});
  applyPreset(ex,"plan");
  return ex;
}
/* зоны и ключи выбранных операций - по ним подсказки идут первыми */
function exCtx(ops){
  const st=ops.filter(o=>!o.ext);
  const zones=[...new Set(st.map(o=>o.zone).filter(z=>EX_AREAS[z]))];
  return {zones,keys:st.map(o=>o.key)};
}
function exScore(ch,ctx){
  if(ch.ops&&ch.ops.some(k=>ctx.keys.includes(k)))return 3;
  if(ch.z==="all")return 1;
  return ch.z.some(z=>ctx.zones.includes(z))?2:0;
}
function exFixZone(ex,ctx){
  if(!ex.zone||!EX_AREAS[ex.zone]||(ctx.zones.length&&!ctx.zones.includes(ex.zone)))ex.zone=ctx.zones[0]||"";
  const A=EX_AREAS[ex.zone]||[];
  if(!A.some(a=>a.id===ex.area))ex.area=A.length?A[0].id:"";
  const a=A.find(x=>x.id===ex.area);
  if(!a||(!a.r&&ex.side!=="both"))ex.side="both";
}
function applyPreset(ex,type){
  const P=EX_PRESET[type], keepDx=type==="noshow"&&ex.sel.dx&&ex.sel.dx.some(id=>id!=="dx_none");
  ex.type=type;
  /* при неявке анамнез предыдущего осмотра остается (кроме повода обращения) */
  const keepMorbi=type==="noshow"&&ex.sel.morbi?ex.sel.morbi.filter(id=>!["m_came","m_dress","m_sut"].includes(id)):null;
  EX_FIELDS.forEach(f=>{if(f==="dx"&&keepDx)return;ex.sel[f]=f==="morbi"&&keepMorbi?keepMorbi:[...P[f]];});
  if(P.next>0){const d=exD(ex.date)||new Date();ex.next={on:true,date:isoDate(addDays(d,P.next)),time:ex.next&&ex.next.time||"10:00"};}
  else if(ex.next)ex.next.on=false;
}
/* отметить облачко с учетом взаимоисключений и связок (осложнение тянет статус, манипуляцию, назначение и срок явки) */
function exPick(ex,f,id){
  const s=new Set(ex.sel[f]), ch=EX_CHIP[id];
  const drop=pred=>[...s].forEach(o=>{if(o!==id&&pred(EX_CHIP[o]))s.delete(o);});
  if(s.has(id)){s.delete(id);ex.sel[f]=EX_CHIPS.filter(c=>s.has(c.id)).map(c=>c.id);return;}
  s.add(id);
  if(ch.x&&/none$/.test(ch.x))drop(()=>true);
  else{drop(o=>o.x&&/none$/.test(o.x));
    if(ch.x==="ph")drop(o=>o.p);
    else if(ch.x)drop(o=>o.x===ch.x);
    if(ch.p)s.delete("n_noanswer");}
  ex.sel[f]=EX_CHIPS.filter(c=>s.has(c.id)).map(c=>c.id);
  if(ch.next){const d=exD(ex.date)||new Date();ex.next.on=true;ex.next.date=isoDate(addDays(d,ch.next));}
}
const exOrdered=(ex,f)=>EX_CHIPS.filter(c=>c.f===f&&ex.sel[f].includes(c.id));
function exArea(ex){const a=(EX_AREAS[ex.zone]||[]).find(x=>x.id===ex.area);if(!a)return "";return ex.side==="r"&&a.r?a.r:(ex.side==="l"&&a.l?a.l:a.both);}
/* ---------- текст граф ---------- */
function exComplaints(c,ex){
  if(ex.type==="noshow")return "-";
  const ch=exOrdered(ex,"compl"), area=exArea(ex), a=ch.filter(x=>x.a).map(x=>x.t), parts=[];
  if(a.length)parts.push(a.join(", ")+(area?" "+area:""));
  ch.filter(x=>!x.a).forEach(x=>parts.push(gx(x.t,c)));
  return parts.concat(ex.cus.compl).join(", ")||"-";
}
function exMorbi(c,ops,ex,prev){
  const od=exD($("exOpDate").value), st=ops.filter(o=>!o.ext);
  let s=["оперативное лечение от "+(od?fmtDMY(od):"__.__.____")+(st.length?" - "+opNames(st):"")]
    .concat(exOrdered(ex,"morbi").map(x=>gx(x.t,c)),ex.cus.morbi).join(", ")+".";
  if(prev&&ex.prevLine&&prev.type!=="noshow"){
    const pd=exD(prev.date), recs=exOrdered(prev,"rec").map(x=>x.t).concat(prev.cus.rec);
    s+=" "+(pd?fmtDMY(pd):"")+" "+gx("{осмотрена|осмотрен}",c)+(recs.length?", назначено: "+recs.join("; "):"")
      +(prev.next.on&&prev.next.date?". Явка назначена на "+fmtDMY(exD(prev.next.date))+(prev.next.time?" в "+prev.next.time:""):"")+".";
  }
  return s;
}
function exLocal(c,ex){
  if(ex.type==="noshow")return gx("осмотр не проводился - {пациентка на осмотр не явилась|пациент на осмотр не явился}",c);
  const ch=exOrdered(ex,"local"), area=exArea(ex), a=ch.filter(x=>x.a).map(x=>x.t), parts=[];
  if(a.length)parts.push(a.join(", ")+(area?" в области "+area:""));
  ch.filter(x=>!x.a).forEach(x=>parts.push(gx(x.t,c)));
  return ucFirst(parts.concat(ex.cus.local).join(", "))||BLANK;
}
function exDx(c,ex){const d=exOrdered(ex,"dx").filter(x=>x.id!=="dx_none").map(x=>x.t.replace(/\.$/,""));return d.length?d.join(". ")+".":"нет";}
function exRec(c,ex){
  const l=exOrdered(ex,"rec").map(x=>gx(x.t,c)).concat(ex.cus.rec);
  if(ex.next.on&&ex.next.date)l.push("Обязательная явка "+fmtDMY(exD(ex.next.date))+(ex.next.time?" в "+ex.next.time:"")+"!");
  return l;
}
function exConcl(c,ex){
  const ch=exOrdered(ex,"concl");
  let s=ch.filter(x=>!x.p&&x.id!=="n_noanswer").map(x=>gx(x.t,c)).concat(ex.cus.concl).join(", ");
  if(s)s+=".";
  const ph=ch.filter(x=>x.p).map(x=>gx(x.t,c));
  if(ex.sel.concl.includes("n_noanswer"))s+=(s?" ":"")+"Дозвониться по телефону не удалось.";
  else if(ph.length)s+=(s?" ":"")+"При связи по телефону: "+ph.join(", ")+".";
  return s||BLANK;
}
/* анамнез жизни одним абзацем - как в осмотрах отделения */
function lifeCompact(c){
  if(c.anamnesis)return oneLine(c.anamnesis.replace(/^\s*анамнез жизни\s*[:.\-]?\s*/i,''));
  const al=c.allergy==="отрицает"?"не отягощен":c.allergy;
  const th=c.therapy==="отрицает"?"Постоянную терапию отрицает.":"На постоянной основе принимает: "+c.therapy+".";
  return "Хронические заболевания: "+c.chronic+". Операции: отрицает. Вирусные гепатиты, ВИЧ, туберкулез - отрицает. Наследственность "+c.heredity+". Аллергологический анамнез: "+al+". Вредные привычки: "+c.habits+". "+th;
}
/* ---------- документ осмотра (формат осмотров отделения) ---------- */
function buildExamDoc(c,ops,ex,i,prev){
  const D=exD(ex.date)||new Date(), who=c.doctors[0], noshow=ex.type==="noshow";
  let h=docHeader(c,D,who);
  h+=PC('<b>ОСМОТР</b>')+PC('лечащим врачом в отделении')+PC('<b>'+fmtDate(D)+' время: '+hmToText(ex.time||"10:00")+'</b>')+PB();
  h+=BL('Жалобы:',esc(exComplaints(c,ex)));
  h+=BL('Анамнез заболевания:',esc(exMorbi(c,ops,ex,prev)));
  h+=BL('Анамнез жизни:',esc(c.txt.exLife||lifeCompact(c)));
  h+=PB()+P('<b>ФИЗИКАЛЬНОЕ ИССЛЕДОВАНИЕ:</b>');
  const v=ex.vit, nose=ex.sel.local.includes("l_nbbad")?"Носовое дыхание затруднено":"Дыхание через нос - свободное";
  h+=P(esc(noshow?gx("не проводилось в связи с неявкой {пациентки|пациента} на осмотр",c)
    :T.physShort.replace("{HR}",v.HR||BLANK).replace("{BP}",v.BP||BLANK).replace("{T}",v.T||BLANK).replace("{NOSE}",nose)));
  h+=PB()+BL('ЛОКАЛЬНЫЙ СТАТУС:',esc(exLocal(c,ex)));
  const done=noshow?[]:exOrdered(ex,"done").map(x=>x.t).concat(ex.cus.done);
  if(done.length)h+=BL('Выполнено:',esc(done.join(", ")+"."));
  h+=PB()+BL('Основное заболевание:',esc(c.diagAll))+BL('Осложнения основного:',esc(exDx(c,ex)))
    +BL('Сопутствующий диагноз:',esc(c.concom))
    +BL('Обоснование предварительного диагноза (диагноза при поступлении):',noshow?'диагноз поставлен на основании данных предыдущих обследований и медицинской документации':T.justify);
  h+=PB();
  if(noshow)h+=BL('Заключение:',esc(exConcl(c,ex)));
  else{const r=exRec(c,ex);h+=P('<b>Рекомендовано:</b>');r.forEach(t=>h+=P('- '+esc(t)));if(!r.length)h+=P(BLANK);}
  h+=signBlock(c,who);
  return docShell("Осмотр "+fmtShort(D)+(noshow?" (неявка)":""),h,"exam-"+ex.id);
}
function chipBtn(ex,f,ch,ctx){
  const on=ex.sel[f].includes(ch.id), hot=exScore(ch,ctx)===3;
  return '<button type="button" class="qchip xchip'+(on?' on':'')+(hot?' hot':'')+'" data-f="'+f+'" data-id="'+ch.id+'" title="'+esc(ch.t)+'">'+esc(ch.t.replace(/\{([^|{}]*)\|([^|{}]*)\}/g,"$1"))+'</button>';
}
function fieldHtml(ex,f,ctx,extra){
  const all=EX_CHIPS.filter(c=>c.f===f), top=all.filter(c=>exScore(c,ctx)>0), rest=all.filter(c=>exScore(c,ctx)===0);
  const shownRest=ex.more[f]?rest:rest.filter(c=>ex.sel[f].includes(c.id));
  let h='<div class="exf" data-f="'+f+'"><div class="exl">'+EX_LABEL[f]+(extra||"")+'</div><div class="quick">'
    +top.concat(shownRest).map(ch=>chipBtn(ex,f,ch,ctx)).join("")
    +ex.cus[f].map((t,k)=>'<span class="qchip xchip on cus">'+esc(t)+'<button type="button" data-act="cusdel" data-f="'+f+'" data-k="'+k+'" title="Убрать">×</button></span>').join("")
    +(rest.length?'<button type="button" class="qchip more" data-act="more" data-f="'+f+'">'+(ex.more[f]?'скрыть другие зоны':'ещё '+rest.length)+'</button>':'')
    +'</div>';
  if(f!=="dx")h+='<input type="text" class="excus" data-cus="'+f+'" placeholder="своя строка - Enter" autocomplete="off">';
  return h+'</div>';
}
function renderExams(){
  const {c,ops}=prepare(), ctx=exCtx(ops), od=exD($("exOpDate").value);
  $("exList").innerHTML=exams.map((ex,i)=>{
    exFixZone(ex,ctx);
    const D=exD(ex.date), noshow=ex.type==="noshow";
    const day=od&&D?Math.round((D-od)/864e5):null;
    const head='<div class="exhead"><button type="button" class="exttl" data-act="open"><span class="exn">'+(i+1)+'</span>'
      +(D?fmtDMY(D):"без даты")+' · '+esc(EX_TYPES.find(t=>t[0]===ex.type)[1])+(day!==null&&day>=0?'<span class="exdays">'+day+'-е сутки</span>':'')+'</button>'
      +(exams.length>1?'<button type="button" class="x" data-act="del" title="Удалить этот осмотр">×</button>':'')+'</div>';
    if(!ex.open)return '<div class="excard closed" data-i="'+i+'">'+head+'</div>';
    let b='<div class="seg extype">'+EX_TYPES.map(([k,l])=>'<button type="button" data-act="type" data-t="'+k+'" class="'+(ex.type===k?'on':'')+'" title="Заполнит карточку шаблоном">'+l+'</button>').join("")+'</div>';
    b+='<div class="row2 exdt"><div class="fld"><label>Дата осмотра</label><input type="date" data-k="date" value="'+ex.date+'"></div>'
      +'<div class="fld"><label>Время</label><input type="time" data-k="time" value="'+ex.time+'"></div></div>';
    if(!noshow){
      const zs=ctx.zones.length?ctx.zones:Object.keys(EX_AREAS);
      if(zs.length>1)b+='<div class="exsel"><span class="exsl">Зона</span>'+zs.map(z=>'<button type="button" class="qchip'+(ex.zone===z?' on':'')+'" data-act="zone" data-z="'+z+'">'+EX_ZONE_LABEL[z]+'</button>').join("")+'</div>';
      const A=EX_AREAS[ex.zone]||[], a=A.find(x=>x.id===ex.area);
      if(A.length)b+='<div class="exsel"><span class="exsl">Область</span>'+A.map(x=>'<button type="button" class="qchip'+(ex.area===x.id?' on':'')+'" data-act="area" data-a="'+x.id+'">'+x.label+'</button>').join("")+'</div>';
      if(a&&a.r)b+='<div class="exsel"><span class="exsl">Сторона</span>'+[["both","с обеих сторон"],["r","справа"],["l","слева"]].map(([s,l])=>'<button type="button" class="qchip'+(ex.side===s?' on':'')+'" data-act="side" data-s="'+s+'">'+l+'</button>').join("")+'</div>';
      b+=fieldHtml(ex,"compl",ctx);
    }
    b+=fieldHtml(ex,"morbi",ctx,i>0?'<label class="exprev"><input type="checkbox" data-act="prev"'+(ex.prevLine?' checked':'')+'> + строка о предыдущем осмотре</label>':'');
    if(!noshow){
      b+='<div class="exf"><div class="exl">Показатели</div><div class="row3 exvit">'
        +'<div class="fld"><label>t, °C</label><input type="text" data-v="T" value="'+esc(ex.vit.T)+'"></div>'
        +'<div class="fld"><label>ЧСС</label><input type="text" data-v="HR" value="'+esc(ex.vit.HR)+'"></div>'
        +'<div class="fld"><label>АД</label><input type="text" data-v="BP" value="'+esc(ex.vit.BP)+'"></div></div></div>';
      b+=fieldHtml(ex,"local",ctx)+fieldHtml(ex,"dx",ctx)+fieldHtml(ex,"done",ctx)+fieldHtml(ex,"rec",ctx);
      b+='<div class="exnext"><label class="optchk"><input type="checkbox" data-act="next"'+(ex.next.on?' checked':'')+'> Обязательная явка</label>'
        +'<input type="date" data-k="ndate" value="'+(ex.next.date||"")+'"><input type="time" data-k="ntime" value="'+(ex.next.time||"")+'"></div>';
    }else{
      b+=fieldHtml(ex,"dx",ctx)+fieldHtml(ex,"concl",ctx);
      b+='<div class="hint">Физикальное исследование и локальный статус: «не проводилось» - пациентки не было на осмотре.</div>';
    }
    return '<div class="excard" data-i="'+i+'">'+head+'<div class="exbody">'+b+'</div></div>';
  }).join("");
}
const exAt=el=>{const card=el.closest(".excard");return card?exams[+card.dataset.i]:null;};
$("exList").addEventListener("click",e=>{
  const t=e.target, ex=exAt(t); if(!ex)return;
  const chip=t.closest("button[data-id]");
  if(chip){exPick(ex,chip.dataset.f,chip.dataset.id);renderExams();schedule();return;}
  const b=t.closest("[data-act]"); if(!b)return;
  const act=b.dataset.act;
  if(act==="open"){ex.open=!ex.open;}
  else if(act==="del"){if(!confirm("Удалить этот осмотр?"))return;exams.splice(exams.indexOf(ex),1);}
  else if(act==="type"){applyPreset(ex,b.dataset.t);}
  else if(act==="zone"){ex.zone=b.dataset.z;ex.area="";ex.side="both";}
  else if(act==="area"){ex.area=b.dataset.a;}
  else if(act==="side"){ex.side=b.dataset.s;}
  else if(act==="more"){ex.more[b.dataset.f]=!ex.more[b.dataset.f];}
  else if(act==="cusdel"){ex.cus[b.dataset.f].splice(+b.dataset.k,1);}
  else if(act==="next"||act==="prev")return;   /* галочки - в change */
  else return;
  renderExams();schedule();
});
$("exList").addEventListener("change",e=>{
  const t=e.target, ex=exAt(t); if(!ex)return;
  if(t.dataset.act==="next"){ex.next.on=t.checked;if(t.checked&&!ex.next.date)ex.next.date=isoDate(addDays(exD(ex.date)||new Date(),3));renderExams();}
  else if(t.dataset.act==="prev"){ex.prevLine=t.checked;}
  else if(t.dataset.k==="date"||t.dataset.k==="time"){ex[t.dataset.k]=t.value;renderExams();}
  else if(t.dataset.k==="ndate"||t.dataset.k==="ntime")renderExams();
  schedule();
});
$("exList").addEventListener("input",e=>{
  const t=e.target, ex=exAt(t); if(!ex)return;
  if(t.dataset.v){ex.vit[t.dataset.v]=t.value.trim();schedule();}
  else if(t.dataset.k==="ndate"){ex.next.date=t.value;ex.next.on=!!t.value;schedule();}
  else if(t.dataset.k==="ntime"){ex.next.time=t.value;schedule();}
});
$("exList").addEventListener("keydown",e=>{
  const t=e.target; if(!t.dataset.cus||e.key!=="Enter")return;
  e.preventDefault();
  const ex=exAt(t), v=t.value.trim(); if(!ex||!v)return;
  const f=t.dataset.cus; ex.cus[f].push(v); renderExams(); schedule();
  const card=$("exList").querySelector('.excard[data-i="'+exams.indexOf(ex)+'"] input[data-cus="'+f+'"]'); if(card)card.focus();
});
/* следующий осмотр - копия предыдущего: дата - назначенная явка, строка о предыдущем осмотре */
$("exAdd").addEventListener("click",()=>{
  const p=exams[exams.length-1];
  const ex=p?JSON.parse(JSON.stringify(p)):newExam();
  ex.id=++exSeq; ex.open=true; ex.prevLine=true; ex.more={};
  if(p){ex.date=p.next.on&&p.next.date?p.next.date:isoDate(addDays(exD(p.date)||new Date(),3));ex.time=p.next.on&&p.next.time?p.next.time:p.time;ex.next={on:false,date:"",time:p.next.time||"10:00"};}
  exams.forEach(x=>x.open=false); exams.push(ex);
  renderExams(); schedule(); toast("Добавлен осмотр - выберите тип (например, «Неявка»)");
});
$("exOpDate").addEventListener("change",()=>{renderExams();schedule();});
/* ---------- переключатель «История болезни | Осмотр» ---------- */
