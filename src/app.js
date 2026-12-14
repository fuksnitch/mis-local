const MONTHS=["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const pad=n=>String(n).padStart(2,"0");
const lcFirst=s=>s?s.charAt(0).toLowerCase()+s.slice(1):s;
const ucFirst=s=>s?s.charAt(0).toUpperCase()+s.slice(1):s;
const normKey=x=>String(x).replace(/<[^>]+>/g,"").trim().toLowerCase();
const uniq=arr=>{const seen=new Set();return arr.filter(x=>{const k=normKey(x);if(!k||seen.has(k))return false;seen.add(k);return true;});};
const FIO_BLANK="_______________________";
const BLANK="________";
const PAGE_BREAK="page-break-before:always;mso-page-break-before:always;";

const PM='margin:0 0 0 -1.5cm;padding:0;font-family:\'Times New Roman\',Times,serif;font-size:11pt;line-height:1.15;color:#000;';
const P  =html=>'<p style="'+PM+'">'+html+'</p>';
const PC =html=>'<p style="'+PM+'text-align:center">'+html+'</p>';
const PB =()=>'<p style="'+PM+'">&nbsp;</p>';
const PR =html=>'<p style="'+PM+'text-align:right">'+html+'</p>';
const BL =(label,text)=>P('<b>'+label+'</b> '+(text||''));
function BLmulti(label,text){
  const lines=String(text).split("\n").map(s=>s.trim()).filter(Boolean);
  if(!lines.length)return BL(label,"");
  return BL(label,esc(lines[0]))+lines.slice(1).map(l=>P(esc(l))).join("");
}
const linesP=text=>String(text).split("\n").map(s=>s.trim()).filter(Boolean).map(l=>P(esc(l))).join("");
const oneLine=text=>String(text).split("\n").map(s=>s.trim()).filter(Boolean).join(" ");

function fmtDate(d){return pad(d.getDate())+" "+MONTHS[d.getMonth()]+" "+d.getFullYear()+" г.";}
function fmtShort(d){return pad(d.getDate())+"."+pad(d.getMonth()+1)+"."+String(d.getFullYear()).slice(2);}
function fmtDMY(d){return pad(d.getDate())+"."+pad(d.getMonth()+1)+"."+d.getFullYear();}
function fmtTime(h,m){return pad(h)+" час. "+pad(m)+" мин.";}
function localISO(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
function ageAt(dob,on){
  let a=on.getFullYear()-dob.getFullYear();
  if(on.getMonth()<dob.getMonth()||(on.getMonth()===dob.getMonth()&&on.getDate()<dob.getDate()))a--;
  return a;
}
function yearsWord(n){const a=n%10,b=n%100;if(a===1&&b!==11)return"год";if(a>=2&&a<=4&&(b<12||b>14))return"года";return"лет";}
function detectSex(fio,mode){
  if(mode==="f")return"f"; if(mode==="m")return"m";
  const parts=fio.trim().toLowerCase().split(/\s+/); if(!parts[0])return"f";
  if(parts[2]){
    if(/(вна|чна|кызы)$/.test(parts[2]))return"f";
    if(/(вич|ич|оглы)$/.test(parts[2]))return"m";
  }
  const sur=parts[0];
  if(/(ова|ева|ёва|ина|ына|ая)$/.test(sur))return"f";
  if(/(ов|ев|ёв|ин|ын|ий|ой|ых|их)$/.test(sur))return"m";
  if(parts[1]&&/[аяь]$/.test(parts[1]))return"f";
  return"f";
}
const BLOOD_TXT={
 "0(I)+":{group:"0 (I) первая",rh:"(+) положительный"},
 "0(I)-":{group:"0 (I) первая",rh:"(−) отрицательный"},
 "A(II)+":{group:"А (II) вторая",rh:"(+) положительный"},
 "A(II)-":{group:"А (II) вторая",rh:"(−) отрицательный"},
 "B(III)+":{group:"В (III) третья",rh:"(+) положительный"},
 "B(III)-":{group:"В (III) третья",rh:"(−) отрицательный"},
 "AB(IV)+":{group:"АВ (IV) четвертая",rh:"(+) положительный"},
 "AB(IV)-":{group:"АВ (IV) четвертая",rh:"(−) отрицательный"}};

const opsBox=$("ops");
const ZONE_LABELS=LIPO_ZONES.flatMap(g=>g[1]).map(z=>z.label).join(" ");
function renderCatalog(){
  $("parking").append($("implBox"),$("lipoBox"));
  opsBox.replaceChildren();
  profile.groups.forEach(title=>{
    const keys=Object.keys(OPS).filter(k=>OPS[k].group===title);
    if(!keys.length)return;
    const g=document.createElement("div");g.className="opgroup collapsed";
    g.innerHTML='<button type="button" class="opgroup-title"><svg class="i gchev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>'
      +'<span>'+esc(title)+'</span><span class="gcount"></span></button><div class="opgroup-body"></div>';
    const body=g.querySelector(".opgroup-body");
    keys.forEach(k=>{
      const o=OPS[k], lipo=k==="lipo";
      const w=document.createElement("div");w.className="op-wrap";w.dataset.k=k;
      w.dataset.search=(o.label+" "+(o.name||"")+" "+(o.code||"")+" "+title+(lipo?" "+ZONE_LABELS:"")).toLowerCase();
      const meta=lipo?'зоны отмечаются после выбора · ~30 мин на зону':esc(o.code||"без кода")+' · ~'+(o.dur||40)+' мин';
      w.innerHTML='<label class="op"><input type="checkbox" value="'+k+'"'+(operationQueue.includes(k)?' checked':'')+'><span class="op-check"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17 19 7"/></svg></span>'
        +'<span class="op-text"><span class="op-name">'+esc(o.label)+'</span>'
        +'<span class="op-meta">'+meta+(o.big?' · <em>с ночёвкой</em>':'')+'</span></span></label>'
        +'<div class="op-extra" hidden><div class="op-opts"></div></div>';
      body.appendChild(w);
    });
    g.querySelector(".opgroup-title").addEventListener("click",()=>{g.classList.toggle("collapsed");g.dataset.user="1";});
    opsBox.appendChild(g);
  });
}
const cardInputs=()=>[...opsBox.querySelectorAll("label.op > input")];
function syncGroups(){
  const q=$("opFilter").value.trim();
  opsBox.querySelectorAll(".opgroup").forEach(g=>{
    const n=g.querySelectorAll("label.op > input:checked").length, total=g.querySelectorAll(".op-wrap").length;
    g.querySelector(".gcount").textContent=n?n+" из "+total:String(total);
    g.classList.toggle("has-sel",n>0);
    if(!q&&!g.dataset.user)g.classList.toggle("collapsed",n===0);
  });
}
$("opFilter").addEventListener("input",()=>{
  const q=$("opFilter").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  opsBox.querySelectorAll(".opgroup").forEach(g=>{
    let any=false;
    g.querySelectorAll(".op-wrap").forEach(w=>{
      const show=!q.length||q.every(x=>w.dataset.search.includes(x))||w.querySelector("label.op > input").checked;
      w.hidden=!show; if(show)any=true;
    });
    g.hidden=!any;
    if(q.length)g.classList.toggle("collapsed",!any); else {delete g.dataset.user;}
  });
  if(!q.length)syncGroups();
});
$("lipoZones").innerHTML=LIPO_ZONES.map(([g,zs])=>'<div class="lipo-g"><div class="lipo-g-t">'+esc(g)+'</div><div class="lipo-grid">'
  +zs.map(z=>'<label class="optchk"><input type="checkbox" value="'+z.id+'"> '+esc(z.label)+'</label>').join("")+'</div></div>').join("");
const operationQueue = [];
const lipoZoneIds=()=>[...document.querySelectorAll("#lipoZones input:checked")].map(i=>i.value);
const lipoCard=()=>opsBox.querySelector('label.op > input[value="lipo"]');
const selKeys = () => operationQueue.filter(k=>k!=="external"&&OPS[k]&&(k!=="lipo"||lipoZoneIds().length));
const isBigKey=k=>!!OPS[k]?.big;
function updateDischDefault(){
  if(!$("tDisch").dataset.dirty)$("tDisch").value=$("overnight").checked?"12:00":"14:00";
}
function updatePanels(){
  $("nightsRow").hidden=!$("overnight").checked;
  $("consultRow").hidden=!$("consult").checked;
}
const optVals={};   /* key -> {id: value}; сохраняются при снятии/повторном выборе операции */
const optDefaults=k=>Object.fromEntries((VARIANTS[k]?.opts||[]).map(x=>[x.id,x.def]));
const optOf=k=>Object.assign(optDefaults(k),optVals[k]||{});
function optsHtml(k){
  const v=optOf(k);
  return (VARIANTS[k]?.opts||[]).map(x=>{
    const id='opt_'+k+'_'+x.id;
    if(x.type==="check")return '<label class="optchk" for="'+id+'"><input type="checkbox" id="'+id+'" data-k="'+k+'" data-o="'+x.id+'"'+(v[x.id]?' checked':'')+'> '+esc(x.label)+'</label>';
    if(x.type==="text")return '<div class="optsel"><label for="'+id+'">'+esc(x.label)+'</label><input type="text" id="'+id+'" data-k="'+k+'" data-o="'+x.id+'" value="'+esc(v[x.id]||"")+'" placeholder="'+esc(x.ph||"")+'" autocomplete="off"></div>';
    return '<div class="optsel"><label for="'+id+'">'+esc(x.label)+'</label><select id="'+id+'" data-k="'+k+'" data-o="'+x.id+'">'
      +x.choices.map(([cv,ct])=>'<option value="'+cv+'"'+(v[x.id]===cv?' selected':'')+'>'+esc(ct)+'</option>').join("")+'</select></div>';
  }).join("");
}
function renderOpts(){
  const park=$("parking"); let implHost=null;
  opsBox.querySelectorAll(".op-wrap").forEach(w=>{
    const k=w.dataset.k, on=w.querySelector("label.op > input").checked, ex=w.querySelector(".op-extra");
    const opts=on?optsHtml(k):"";
    w.querySelector(".op-opts").innerHTML=opts;
    if(on&&OPS[k].implant&&!implHost)implHost=ex;
    if(k==="lipo")(on?ex:park).appendChild($("lipoBox"));
    ex.hidden=!(on&&(opts||k==="lipo"||(OPS[k].implant&&implHost===ex)));
  });
  (implHost||park).appendChild($("implBox"));
  syncGroups();
}

const ops2Sel=new Set();
function renderOps2(){
  const on=$("doc2On").checked;
  $("doc2Box").hidden=!on; $("consult2Fld").hidden=!on;
  const keys=selKeys();
  $("ops2List").innerHTML=keys.length?keys.map(k=>'<label class="optchk"><input type="checkbox" value="'+k+'"'+(ops2Sel.has(k)?' checked':'')+'> '+esc(OPS[k].label)+'</label>').join("")
    :'Сначала выберите операции в разделе 2.';
}
$("ops2List").addEventListener("change",event=>{
  const field=event.target;
  if(field.checked)ops2Sel.add(field.value);else ops2Sel.delete(field.value);
  schedule();
});
$("doc2On").addEventListener("change",()=>{renderOps2();schedule();});

let prevAnyBig=false;
let manualStay=false;
opsBox.addEventListener("input",e=>{
  const el=e.target;
  if(el.dataset.o&&el.type==="text"){const k=el.dataset.k;optVals[k]=optVals[k]||{};optVals[k][el.dataset.o]=el.value;schedule();}
});
opsBox.addEventListener("change",e=>{
  const el=e.target;
  if(el.dataset.o){   /* параметр операции */
    const k=el.dataset.k; optVals[k]=optVals[k]||{};
    optVals[k][el.dataset.o]=el.type==="checkbox"?el.checked:el.value;
    schedule(); return;
  }
  if(el.closest("#lipoZones")){onOpsChange();return;}
  if(el.matches("label.op > input")){
    if(el.checked){ if(!operationQueue.includes(el.value))operationQueue.push(el.value); }
    else removeFromQueue(el.value);
    onOpsChange();
  }
});
function onOpsChange(){
  const anyBig=selKeys().some(isBigKey);
  if(anyBig&&!prevAnyBig&&!manualStay)$("overnight").checked=true;
  prevAnyBig=anyBig;
  updateDischDefault();updatePanels();renderOpts();renderOps2();
  renderRecommendations();
  schedule();
}
$("overnight").addEventListener("change",()=>{manualStay=true;updateDischDefault();updatePanels();});
$("consult").addEventListener("change",updatePanels);
$("tDisch").addEventListener("input",()=>{$("tDisch").dataset.dirty="1";});

const val=id=>$(id).value.trim();
function collect(){
  const sel=selKeys();
  const fio=val("fio");
  const dop=$("dop").value?new Date($("dop").value+"T00:00:00"):new Date(new Date().setHours(0,0,0,0));
  const overnight=$("overnight").checked;
  let anest=$("anest").value;
  if(anest==="auto")anest=sel.some(isBigKey)?"eth":"lma";
  const c={
    sel, fio, fioText:fio||FIO_BLANK, card:val("card"),
    dob:$("dob").value?new Date($("dob").value+"T00:00:00"):null, dop,
    sex:detectSex(fio,$("sex").value),
    blood:$("blood").value, height:val("height"), weight:val("weight"),
    allergy:val("allergy")||"отрицает", habits:val("habits")||"отрицает", past:val("past")||"простудные, детские инфекции",
    therapy:val("therapy")||"отрицает", heredity:val("heredity")||"не отягощена", implHist:val("implHist")||"отрицает",
    concom:oneLine($("concom").value)||"нет", compl:val("compl")||"нет",
    anamnesis:val("anamnesis"), labs:val("labs"),
    anest, A:ANEST[anest],
    overnight, nights:overnight?Math.min(7,Math.max(1,parseInt($("nights").value,10)||1)):0,
    opStart:$("tOpStart").value, opEnd:$("tOpEnd").value||"",
    tPrimary:$("tPrimary").value, tPreop:$("tPreop").value,
    tEve:$("tEve").value, tMor:$("tMor").value, tDay:$("tDay").value,
    tDisch:$("tDisch").value,
    consult:$("consult").checked, dConsult:$("dConsult").value?new Date($("dConsult").value+"T00:00:00"):null,
    bloodLoss:$("bloodLoss").value, phone:val("phone"),
    abx:val("abx"), abxOut:val("abxOut"),
    primaryDiagnosis:val("primaryDiagnosis"),
    doctor:val("doctor")||BLANK, position:val("position")||"Врач - пластический хирург",
    doc2:$("doc2On").checked?{name:val("doctor2")||BLANK,position:val("position2")||"Врач - пластический хирург",phone:val("phone2"),assistant:val("assistant2")}:null,
    ops2:ops2Sel,
    dConsult2:$("dConsult2").value?new Date($("dConsult2").value+"T00:00:00"):null,
    assistant:val("assistant")||"------", nurse:val("nurse")||BLANK, anesth:val("anesth")||BLANK, anesNurse:val("anesNurse")||BLANK,
    impl:{brand:val("implBrand"),vol:val("implVol"),ref:val("implRef"),snR:val("implSnR"),snL:val("implSnL")},
    chronic:val("chronic")||"отрицает",
    vit:{adm:{HR:val("hrAdm"),BP:val("bpAdm"),T:val("tAdm")},
         post:{HR:val("hrPost"),BP:val("bpPost"),T:val("tPost")},
         disch:{HR:val("hrDis"),BP:val("bpDis"),T:val("tDis")}},
    lipoInf:val("lipoInf"), lipoAsp:val("lipoAsp"), lipoZones:lipoCard()?.checked?lipoZoneIds().map(id=>LIPO_ZONE_BY_ID[id]):[]
  };
  c.ext=extOn?{name:val("extName")||BLANK,position:val("extPos")||"Врач",op:val("extOp"),code:val("extCode"),
    dur:Math.max(0,parseInt($("extDur").value,10)||60),asst:val("extAsst"),diag:oneLine($("extDiag").value),
    complaint:val("extComplaint"),local:oneLine($("extLocal").value),proto:$("extProto").value}:null;
  c.doctors=[{name:c.doctor,position:c.position,phone:c.phone}].concat(c.doc2?[c.doc2]:[]);
  if(c.ext){c.extDoc={name:c.ext.name,position:c.ext.position,phone:val("extPhone")};c.doctors.push(c.extDoc);}
  return c;
}

function joinRu(arr){return arr.length<2?arr.join(""):arr.slice(0,-1).join(", ")+" и "+arr[arr.length-1];}
function implText(c){
  const i=c.impl;
  return (i.brand||BLANK)+" "+(i.vol||"___")+" cc"+(i.ref?" REF "+i.ref:"")+" SN "+(i.snR||BLANK)+" (правый), SN "+(i.snL||BLANK)+" (левый)";
}
function lipoOp(c,zones){
  const hasObl=z=>/област/.test(z.gen.replace(/\(.*?\)/g,""));
  const sorted=zones.filter(z=>!hasObl(z)).concat(zones.filter(hasObl));
  const Z=joinRu(sorted.map(z=>z.gen)), allObl=hasObl(sorted[0]);
  const IN_Z=(allObl?"в ":"в области ")+Z, OF_Z=(allObl?"":"области ")+Z;
  const sub=s=>s.replace(/\{IN_Z\}/g,IN_Z).replace(/\{OF_Z\}/g,OF_Z);
  const back=zones.some(z=>z.back), front=zones.some(z=>!z.back), face=zones.some(z=>z.face), body=zones.some(z=>!z.face);
  const pos=back&&front?"на животе, затем на спине":(back?"на животе":"на спине");
  const o=Object.assign({},OPS.lipo,{key:"lipo",dur:zones.reduce((m,z)=>m+(z.dur||30),0),
    name:sub(OPS.lipo.name),complaint:sub(OPS.lipo.complaint),local:sub(OPS.lipo.local),diag:sub(OPS.lipo.diag),
    position:sub(OPS.lipo.position).replace("{POS}",pos),
    protocol:sub(OPS.lipo.protocol).replace("{INF}",c.lipoInf||"____").replace("{ASP}",c.lipoAsp||"____"),
    abdomen:zones.some(z=>z.abd)});
  if(o.code===START_OPS.lipo.code)o.code=(body?["A16.01.034.001"]:[]).concat(face?["A16.30.058.008"]:[]).join(", ");
  o.short="липосакция "+Z;
  if(face&&OPS.lipo.protocol===START_OPS.lipo.protocol)o.protocol=o.protocol.replace("Компрессионное белье.",body?"Компрессионное белье, круговая компрессионная повязка на шейно-подбородочную область.":"Круговая компрессионная повязка.");
  if(face){

    o.tail=body?"повязки сухие, компрессионное белье, компрессионная повязка на шейно-подбородочной области":"компрессионная повязка на шейно-подбородочной области сухая";
  }
  if(!body){o.zone="face";
    if(OPS.lipo.complaint===START_OPS.lipo.complaint)o.complaint="эстетический дискомфорт от избытков подкожно-жировой клетчатки "+IN_Z;}
  return o;
}
function opList(c){
  return operationQueue.flatMap(key=>{
    if(key==="external"){
      if(!c.ext)return [];
      return [{key,ext:true,label:c.ext.op||"Нештатная операция",name:c.ext.op||BLANK,
        code:c.ext.code,dur:c.ext.dur,complaint:c.ext.complaint,local:c.ext.local,diag:c.ext.diag,
        protocolText:c.ext.proto,zone:"ext"}];
    }
    if(!c.sel.includes(key))return [];
    const entry=OPS[key], original=START_OPS[key];
    const op=key==="lipo"?lipoOp(c,c.lipoZones):{...entry,key};
    if(VARIANTS[key]?.apply&&original){
      const variant={...original};
      VARIANTS[key].apply(variant,optOf(key));
      for(const field of ["name","complaint","local","diag","protocol","tail"]){
        if(op[field]===original[field])op[field]=variant[field];
      }
    }
    const interpolate=text=>String(text||"").replaceAll("{pat}",c.sex==="m"?"пациента":"пациентки").replaceAll("{IMPL}",implText(c));
    op.position=interpolate(op.position);
    op.protocolText=interpolate(op.protocol).replaceAll("{HARVEST}",op.harvest||"");
    return [op];
  });
}
let toastTimer=null;
function toast(msg,kind){
  const t=$("toast");t.textContent=msg;t.className="show "+(kind||"ok");
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.className="";},2800);
}
function setStatus(msg){$("status").textContent=msg||"";}
const plural=(n,a,b,c)=>{const x=n%10,y=n%100;return x===1&&y!==11?a:(x>=2&&x<=4&&(y<12||y>14)?b:c);};
const durText=m=>((m>=60?Math.floor(m/60)+" ч ":"")+(m%60?m%60+" мин":"")).trim();
function setMeta(id,text,on){const el=$(id);el.textContent=text;el.classList.toggle("on",!!on);}
const docCount=c=>(c.consult?c.parts.length:0)+3+(c.overnight?1+c.nights:1)+2;
function updateHints(){
  const {c,ops}=prepare();
  renderSelChips();renderScen();
  $("timeAdj").textContent=timeHint(c,ops);
  $("anamFields").classList.toggle("dim",!!c.anamnesis);
  $("hAnamPaste").textContent=c.anamnesis?"вставлен - заменяет поля ниже":"";
  $("hLabsPaste").textContent=c.labs?"вставлены":"";
  const age=c.dob?ageAt(c.dob,c.dop):null;
  $("hAge").textContent=age!==null&&age>=0&&age<130?age+" "+yearsWord(age):"";
  $("hSex").textContent=c.fio&&$("sex").value==="auto"?(c.sex==="m"?"муж.":"жен.")+" - по ФИО":"";
  const hh=parseFloat(c.height)/100,w=parseFloat(c.weight);
  const bmi=hh>0&&w>0?w/hh/hh:null;
  $("hBmi").textContent=bmi!==null?"ИМТ "+bmi.toFixed(1).replace(".",","):"";
  caprini.read(c.dob,bmi,$("hBmi").textContent,c.opStart,c.opEnd);
  $("hAnest").textContent=$("anest").value==="auto"&&c.sel.length?"→ "+(c.anest==="eth"?"КЭТН":"ЛМА"):"";
  const n=ops.length, ot=opTimes(c,ops), dc=docCount(c);
  $("hOpEnd").textContent=c.opEnd||!n?"":"авто "+minToHM(ot.e);
  $("opSummary").innerHTML=n
    ?'<b>'+n+' '+plural(n,"позиция","позиции","позиций")+'</b> · ≈ '+durText(ot.dur)+' · '+(c.overnight?c.nights+' '+plural(c.nights,"ночь","ночи","ночей"):'одним днём')+' · '+dc+' док.'
    :'Выберите хотя бы одну операцию';
  setMeta("mPatient",c.fio?(c.fio.split(/\s+/)[0]+(age!==null&&age>=0?", "+age:"")):"не заполнено",!!c.fio);
  setMeta("mOps",n?n+" · "+(c.overnight?"ночь":"1 день"):"не выбрано",n>0);
  const anamCustom=!!c.anamnesis||c.chronic!=="отрицает"||c.allergy!=="отрицает"||c.concom!=="нет"||c.compl!=="нет"||c.therapy!=="отрицает";
  setMeta("mAnam",anamCustom?"изменено":"по умолчанию",anamCustom);
  setMeta("mTime",minToHM(ot.s)+"-"+minToHM(ot.e)+(c.consult?" · +приём":""),false);
  const count=caseRecommendations.length;
  setMeta("mRec",count?String(count):"",count>0);
  setMeta("mExam",c.labs?"анализы вставлены":"анализы не вставлены",!!c.labs);
  setMeta("mTeam",c.doctors.map(d=>d.name.split(" ")[0]).join(" + "),c.doctors.length>1);
  $("l_diag1").textContent=c.doc2?"Диагноз - операции врача 1":"Диагноз";
  $("l_local1").textContent=c.doc2?"Локальный статус - операции врача 1":"Локальный статус";
  if(mode==="exam"){$("l_diag1").textContent="Диагноз";
    setMeta("mExams",exams.length+" "+plural(exams.length,"осмотр","осмотра","осмотров"),exams.length>0);}
  return {c,ops};
}
const SHORT_NAMES=[[/^Осмотр (\d\d\.\d\d)\.\d\d( \(неявка\))?/,"Осмотр · $1$2"],[/^Первичный приём.* - (\S+).*/,"Приём · $1"],[/^Первичный приём/,"Приём"],[/^Первичный осмотр/,"Первичный осмотр"],[/^Предоперац/,"Предоперационный"],[/^Протокол/,"Протокол"],
  [/вечер/,"Осмотр · вечер"],[/утро (\d\d\.\d\d)/,"Осмотр · $1"],[/^Осмотр/,"Осмотр"],[/^Выписной эпикриз/,"Выписка"]];
const shortName=t=>{const m=SHORT_NAMES.find(([re])=>re.test(t));return m?t.match(m[0])[0].replace(m[0],m[1]):t;};
let spy=null;
function buildNav(){
  const nav=$("docnav");nav.innerHTML="";
  if(spy)spy.disconnect();
  const sheets=[...document.querySelectorAll("#docs .sheet")].filter(s=>s.querySelector(".doctag"));
  const chips=sheets.map((s,i)=>{
    s.id="doc-"+(i+1);
    const b=document.createElement("button");b.type="button";b.className="navchip"+(i===0?" active":"");
    b.innerHTML='<span class="n">'+(i+1)+'</span>'+esc(shortName(s.dataset.title||""));
    b.title=s.dataset.title||"";
    b.addEventListener("click",()=>s.scrollIntoView({behavior:"smooth",block:"start"}));
    nav.appendChild(b);return b;
  });
  spy=new IntersectionObserver(es=>{
    es.forEach(e=>{if(e.isIntersecting){const i=sheets.indexOf(e.target);chips.forEach((c,j)=>c.classList.toggle("active",j===i));
      chips[i]&&chips[i].scrollIntoView({block:"nearest",inline:"nearest"});}});
  },{root:$("main"),rootMargin:"-25% 0px -65% 0px"});
  sheets.forEach(s=>spy.observe(s));
}

function generate(){
  const {c,ops}=updateHints();
  if(mode==="exam")return showParts(exams.map((ex,i)=>buildExamDoc(c,ops,ex,i,exams[i-1])));
  if(!ops.length)return showParts(caprini.sheets());
  showParts((c.consult?buildConsults(c):[]).concat([buildPrimary(c,ops),buildPreop(c,ops),buildProtocol(c,ops)],
    buildExams(c,ops),buildDischarges(c,ops),caprini.sheets()));
}
function schedule(){ generate(); }
const INPUT_IDS=["fio","card","dob","dop","sex","blood","height","weight","allergy","habits","past","therapy","heredity","implHist","concom","compl","anamnesis","labs",
 "anest","overnight","nights","implBrand","implVol","implRef","implSnR","implSnL","lipoInf","lipoAsp","chronic","hrAdm","bpAdm","tAdm","hrPost","bpPost","tPost","hrDis","bpDis","tDis",
 "tOpStart","tOpEnd","tPrimary","tPreop","tEve","tMor","tDay","tDisch","consult","dConsult",
 "bloodLoss","phone","abx","abxOut","primaryDiagnosis","doctor","assistant","position","nurse","anesth","anesNurse",
 "doctor2","position2","phone2","assistant2","dConsult2",
 "extName","extPos","extPhone","extOp","extCode","extDur","extAsst","extDiag","extComplaint","extLocal","extProto"];
INPUT_IDS.forEach(id=>{$(id).addEventListener("input",schedule);$(id).addEventListener("change",schedule);});
function regenerate(){ generate(); }
$("gen").addEventListener("click",regenerate);
$("togglePanel").addEventListener("click",()=>document.body.classList.toggle("collapsed"));

function pasteInto(id,okMsg){
  return async()=>{
    try{
      const txt=(await navigator.clipboard.readText()).trim();
      if(!txt){toast("Буфер обмена пуст","warn");return;}
      $(id).value=txt; schedule(); toast(okMsg);
    }catch(e){
      $(id).focus(); toast("Браузер не дал прочитать буфер - нажмите Ctrl+V в поле","warn");
    }
  };
}
$("pasteAnam").addEventListener("click",pasteInto("anamnesis","Анамнез вставлен"));
$("pasteLabs").addEventListener("click",pasteInto("labs","Результаты обследования вставлены"));
$("clearAnam").addEventListener("click",()=>{$("anamnesis").value="";schedule();$("anamnesis").focus();});
$("clearLabs").addEventListener("click",()=>{$("labs").value="";schedule();$("labs").focus();});

const PATIENT_DEFAULTS={fio:"",card:"",dob:"",height:"",weight:"",anamnesis:"",labs:"",tOpEnd:"",
  extName:"",extPos:"",extPhone:"",extOp:"",extCode:"",extDur:"60",extAsst:"",extDiag:"",extComplaint:"",extLocal:"",extProto:"",primaryDiagnosis:"",
  abx:"",abxOut:"",
  implVol:"",implRef:"",implSnR:"",implSnL:"",lipoInf:"",lipoAsp:"",dConsult:"",
  blood:"",sex:"auto",allergy:"отрицает",habits:"отрицает",past:"простудные, детские инфекции",therapy:"отрицает",
  heredity:"не отягощена",implHist:"отрицает",concom:"нет",compl:"нет",bloodLoss:"минимальная",chronic:"отрицает",
  hrAdm:"76",bpAdm:"120/70",tAdm:"36,6",hrPost:"72",bpPost:"100/60",tPost:"36,6",hrDis:"72",bpDis:"105/60",tDis:"36,6",
  dConsult2:"",nights:"1",anest:"auto",opFilter:""};
$("newPatient").addEventListener("click",()=>{
  caprini.reset();
  Object.entries(PATIENT_DEFAULTS).forEach(([id,v])=>$(id).value=v);
  document.querySelectorAll("#ops input,#lipoZones input").forEach(i=>i.checked=false);
  operationQueue.length=0; documentEdits.clear(); protocolEdits.clear();
  Object.keys(optVals).forEach(k=>delete optVals[k]); ops2Sel.clear();
  ["overnight","consult","doc2On"].forEach(id=>$(id).checked=false);
  delete $("tDisch").dataset.dirty; prevAnyBig=false; manualStay=false;
  clearAutoEdits(); extOn=false; renderExt(); caseRecommendations.length=0; renderRecommendations();
  $("exOpDate").value=""; exams=mode==="exam"?[newExam()]:[]; if(mode==="exam")renderExams();
  $("opFilter").dispatchEvent(new Event("input"));
  onOpsChange();
  $("dop").value=localISO(new Date());
  Object.entries(DEFAULT_TIMES).forEach(([id,value])=>$(id).value=value);
  generate();
  $("fio").closest("details").open=true;$("fio").focus();
  toast("Форма очищена - новый пациент");
});

document.addEventListener("keydown",e=>{
  if(!(e.ctrlKey||e.metaKey))return;
  if(e.key==="Enter"){e.preventDefault();regenerate();}
  else if(e.code==="KeyS"){e.preventDefault();$("docxBtn").click();}
});

const THEME_KEY="mis-local.legacy.theme";
function applyTheme(t){
  document.documentElement.dataset.theme=t;
  document.querySelectorAll(".sw").forEach(s=>{
    const selected=s.dataset.t===t;
    s.classList.toggle("on",selected);
    s.setAttribute("aria-pressed",String(selected));
  });
}
document.querySelectorAll(".sw").forEach(s=>s.addEventListener("click",()=>{
  applyTheme(s.dataset.t);try{localStorage.setItem(THEME_KEY,s.dataset.t);}catch(e){}
}));
(()=>{let t="ocean";try{t=localStorage.getItem(THEME_KEY)||t;}catch(e){}applyTheme(t);})();
const SCEN={night:{overnight:true,anest:"auto"},day:{overnight:false,anest:"auto"},local:{overnight:false,anest:"local"}};
$("scen").addEventListener("click",e=>{
  const b=e.target.closest("button[data-sc]"); if(!b)return;
  const v=SCEN[b.dataset.sc];
  manualStay=true; $("overnight").checked=v.overnight; $("anest").value=v.anest;
  updateDischDefault(); updatePanels(); schedule();
});
function renderScen(){
  const ov=$("overnight").checked, an=$("anest").value;
  const cur=an==="local"&&!ov?"local":(ov?"night":"day");
  document.querySelectorAll("#scen button").forEach(b=>b.classList.toggle("on",b.dataset.sc===cur));
}

const SEC_STEPS=[["secPatient",1,1],["secOps",2,2],["secExam",0,3],["secHosp",3,0],["secAnam",4,4],["secLabs",5,0],["secRec",6,0],["secTeam",7,5]];
function setMode(m){
  if(m===mode)return;
  mode=m;
  document.body.classList.toggle("mode-exam",m==="exam");
  document.querySelectorAll("#modeSeg button").forEach(b=>b.classList.toggle("on",b.dataset.m===m));
  SEC_STEPS.forEach(([id,h,x])=>{const s=$(id);if(s)s.querySelector(".step").textContent=String(m==="exam"?x:h);});
  $("secTeam").querySelector(".sec-title").textContent=m==="exam"?"Врач":"Бригада";
  if(m==="exam"){
    if(!exams.length)exams=[newExam()];
    if(!$("exOpDate").value&&$("dop").value&&$("dop").value!==localISO(new Date()))$("exOpDate").value=$("dop").value;
    $("secExam").open=true; renderExams();
  }
  generate();
}
$("modeSeg").addEventListener("click",e=>{const b=e.target.closest("button[data-m]");if(b)setMode(b.dataset.m);});
