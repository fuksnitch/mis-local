const DEFAULT_TIMES={tOpStart:"10:00",tPrimary:"09:00",tPreop:"09:30",tEve:"20:00",tMor:"10:00",tDay:"12:00",tDisch:"14:00"};
const AUTO_FIELDS=["diag1","local1","diag2","local2","exLife"];
const protocolEdits=new Map();
const documentEdits=new Map();
const caseRecommendations=[];
let extOn=false;

function removeFromQueue(key) {
  const index=operationQueue.indexOf(key);
  if(index>=0)operationQueue.splice(index,1);
  ops2Sel.delete(key);
  if(key==="external"){
    extOn=false;
    renderExt();
  }
}
function renderSelChips(){
  const labels=operationQueue.map(key=>key==="external"?val("extOp")||"Операция нештатного хирурга":OPS[key].label);
  const host=$("selOps");
  host.hidden=!labels.length;
  host.innerHTML=labels.map((label,i)=>'<span class="selchip"><span class="t">'+(i+1)+'. '+esc(label)+'</span>'+
    '<button type="button" aria-label="Вверх: '+esc(label)+'" data-move="-1" data-index="'+i+'"'+(i?'':' disabled')+'>↑</button>'+
    '<button type="button" aria-label="Вниз: '+esc(label)+'" data-move="1" data-index="'+i+'"'+(i<labels.length-1?'':' disabled')+'>↓</button>'+
    '<button type="button" aria-label="Убрать: '+esc(label)+'" data-move="0" data-index="'+i+'">×</button></span>').join("");
}
$("selOps").addEventListener("click",event=>{
  const button=event.target.closest("button[data-move]");
  if(!button)return;
  const index=Number(button.dataset.index), offset=Number(button.dataset.move);
  if(offset){
    const target=index+offset;
    [operationQueue[target],operationQueue[index]]=[operationQueue[index],operationQueue[target]];
    renderOps2();
  }else{
    const key=operationQueue[index];
    const checkbox=cardInputs().find(input=>input.value===key);
    if(checkbox)checkbox.checked=false;
    removeFromQueue(key);
  }
  onOpsChange();
});
function renderExt(){
  $("extBox").hidden=!extOn;
  $("extAdd").hidden=extOn;
}
$("extAdd").addEventListener("click",()=>{
  extOn=true;
  operationQueue.push("external");
  renderExt();
  onOpsChange();
  $("extName").focus();
});
$("extDel").addEventListener("click",()=>{removeFromQueue("external");onOpsChange();});
function timeHint(c,ops){
  if(!ops.length||!c.opStart)return "";
  const times=opTimes(c,ops);
  const next=Math.ceil((times.e+(c.overnight?60:30))/5)*5;
  const readable=n=>minToHM(n)+(n>=24*60?" (+1 день)":"");
  return "Ориентир для осмотра: "+readable(next)+(c.overnight?"":", для выписки: "+readable(next+60));
}

function clearAutoEdits(){
  AUTO_FIELDS.forEach(id=>delete $(id).dataset.dirty);
}
for(const id of AUTO_FIELDS){
  $(id).addEventListener("input",()=>{$(id).dataset.dirty="1";schedule();});
}
document.querySelectorAll(".af-reset").forEach(button=>button.addEventListener("click",()=>{
  delete $(button.dataset.for).dataset.dirty;
  schedule();
}));
function populateAuto(id,value){
  const field=$(id), dirty=!!field.dataset.dirty;
  if(!dirty&&field.value!==value)field.value=value;
  const box=field.closest(".autofld");
  box.querySelector(".af-tag").hidden=!dirty;
  box.querySelector(".af-reset").hidden=!dirty;
  return field.value.trim();
}
function protocolEditor(parts){
  const fields=[
    ["intro","Общая вводная",parts.intro],
    ...parts.stages.map(stage=>["stage-"+stage.key,stage.title||"Этап операции",stage.text]),
    ["final","Общий финал",parts.final]
  ];
  const host=$("protocol-fields");
  if([...host.children].map(el=>el.dataset.key).join()!==fields.map(([key])=>key).join()){
    host.replaceChildren(...fields.map(([key,label])=>{
      const field=element("label",label,"fld");
      const area=element("textarea");
      field.dataset.key=key;
      area.rows=key.startsWith("stage-")?6:2;
      area.addEventListener("input",()=>{protocolEdits.set(key,area.value);schedule();});
      field.append(area);
      return field;
    }));
  }
  fields.forEach(([key,label,value],i)=>{
    const field=host.children[i], text=protocolEdits.get(key)??value;
    field.firstChild.data=label;
    const textarea=field.querySelector("textarea");
    if(textarea.value!==text)textarea.value=text;
  });
  const rows=[];
  for(const [key,,value] of fields){
    const stage=parts.stages.find(item=>"stage-"+item.key===key);
    if(stage?.title)rows.push({key:key+"-heading",text:stage.title});
    const text=protocolEdits.get(key)??value;
    text.split("\n").filter(Boolean).forEach((line,i)=>rows.push({key:key+"-"+i,text:line}));
  }
  return rows;
}
function prepare(){
  const c=collect(), ops=opList(c);
  const regular=ops.filter(o=>!o.ext);
  const first=regular.filter(o=>!c.doc2||!c.ops2.has(o.key)), second=regular.filter(o=>!first.includes(o));
  const diagOf=list=>list.length?diagText(list):"";
  const localOf=list=>list.length?localText(list):"";
  const firstDx=populateAuto("diag1",diagOf(first)), secondDx=populateAuto("diag2",diagOf(second));
  const firstLocal=populateAuto("local1",localOf(first)), secondLocal=populateAuto("local2",localOf(second));
  c.txt={exLife:populateAuto("exLife",lifeCompact(c))};
  const orderedSummary=ops.flatMap(op=>{
    const group=first.includes(op)?first:second;
    const id=group===first?"diag1":"diag2";
    if(op.ext||!$(id).dataset.dirty)return [op];
    return op===group[0]?[{...op,diag:group===first?firstDx:secondDx}]:[];
  });
  c.diagAll=diagText(orderedSummary);
  c.localAll=[$("local1").dataset.dirty||$("local2").dataset.dirty?firstLocal+" "+secondLocal:localOf(regular),c.ext?.local].filter(Boolean).join(" ").trim()||BLANK;
  const parts=ops.length?protocolParts(c,ops):{intro:"",stages:[],final:""};
  c.protoLines=protocolEditor(parts);
  c.rec1Lines=recommendationsFor("history").map((value,i)=>(i+1)+". "+value);
  c.rec2Lines=recommendationsFor("patient").map((value,i)=>(i+1)+". "+value);
  c.parts=[{key:"first",who:c.doctors[0],ops:first,diag:firstDx||BLANK,local:firstLocal||BLANK,date:c.dConsult}]
    .concat(c.doc2?[{key:"second",who:c.doc2,ops:second,diag:secondDx||BLANK,local:secondLocal||BLANK,date:c.dConsult2}]:[])
    .concat(c.ext?[{key:"external",who:c.extDoc,ops:ops.filter(o=>o.ext),diag:c.ext.diag||BLANK,local:c.ext.local||BLANK,date:c.dConsult,ext:true}]:[])
    .filter(part=>part.ops.length);
  return {c,ops};
}

function sanitizedEdit(line){
  const copy=line.cloneNode(true);
  const allowed=new Set(["B","STRONG","U","I","EM","BR","SPAN","DIV","P"]);
  for(const child of copy.querySelectorAll("*")){
    if(!allowed.has(child.tagName))child.replaceWith(document.createTextNode(child.textContent||""));
    else for(const attr of [...child.attributes])child.removeAttribute(attr.name);
  }
  return copy.innerHTML;
}
$("docs").addEventListener("input",event=>{
  const line=event.target.closest("[data-paragraph]");
  if(line)documentEdits.set(line.dataset.paragraph,sanitizedEdit(line));
});
$("docs").addEventListener("paste",event=>{
  if(!event.target.closest("[data-paragraph]"))return;
  event.preventDefault();
  document.execCommand("insertText",false,event.clipboardData.getData("text/plain"));
});
function showParts(parts){
  const docs=$("docs");
  if(!parts.length){
    docs.innerHTML='<div class="empty"><h2>'+ (mode==="exam"?"Нет осмотров":"Выберите операции")+'</h2></div>';
    $("docnav").replaceChildren();
    setStatus("");
    return;
  }
  docs.innerHTML=parts.join("").replace(/(?<!подпись)_{2,}/g,m=>'<span class="blank">'+m+'</span>');
  docs.querySelectorAll(".sheet").forEach((sheet,index)=>{
    const tag=sheet.querySelector(".doctag"), title=tag.textContent;
    sheet.dataset.title=title;
    tag.innerHTML='<span class="num">'+(index+1)+'</span>'+esc(title)+'<span class="pg">'+(index?"с новой страницы":"стр. 1")+'</span>';
    const used=new Map();
    let unnamed=0;
    sheet.querySelectorAll(".docbody > p").forEach(line=>{
      if(line.querySelector("img"))return;
      const label=line.dataset.editKey||line.querySelector(":scope > b")?.textContent||"";
      const n=(used.get(label)||0)+1;
      used.set(label,n);
      const key=sheet.dataset.page+"|"+(label?label+"|"+n:"p"+(++unnamed));
      line.dataset.paragraph=key;
      line.contentEditable="true";
      if(documentEdits.has(key))line.innerHTML=documentEdits.get(key);
    });
  });
  buildNav();
  setStatus(parts.length+" "+plural(parts.length,"документ","документа","документов")+" · текст можно править на листе");
}

const recommendationTextKey=text=>text.trim().replace(/\s+/g," ").toLocaleLowerCase("ru");
function recommendationsFor(audience){
  const values=caseRecommendations.filter(item=>[audience,"both"].includes(item.audience))
    .map(item=>item.text.trim()).filter(Boolean);
  const seen=new Set();
  return values.filter(text=>{
    const key=recommendationTextKey(text);
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  });
}
function addCaseRecommendation(text){
  caseRecommendations.push({text,audience:defaultRecommendationAudience});
  renderRecommendations();
  schedule();
}
function addRecommendationSet(set){
  for(const entry of set.items){
    const text=entry.text.trim();
    if(!text)continue;
    const audience=entry.audience||set.audience, source=set.id+":"+entry.id;
    if(caseRecommendations.some(item=>item.source===source||
      (item.audience===audience&&recommendationTextKey(item.text)===recommendationTextKey(text))))continue;
    caseRecommendations.push({text,audience,source});
  }
  renderRecommendations();
  schedule();
}
function renderRecommendations(){
  const visible=profile.recommendations.filter(item=>!item.ops.length||item.ops.some(id=>operationQueue.includes(id)));
  $("recSug").replaceChildren(...visible.map(item=>action(item.label,()=>addRecommendationSet(item),"qchip")));
  $("recList").replaceChildren(...caseRecommendations.map((item,i)=>{
    const text=field("Назначение "+(i+1),item.text,value=>{item.text=value;schedule();},"textarea");
    const audience=selectField("Экземпляр "+(i+1),item.audience,recommendationAudienceOptions,
      value=>{item.audience=value;schedule();});
    return container("recrow case-rec",text,audience,action("Убрать",()=>{
      caseRecommendations.splice(i,1);
      renderRecommendations();
      schedule();
    }));
  }));
}
$("recAdd").addEventListener("click",()=>{
  const text=$("recNew").value.trim();
  if(!text)return;
  $("recNew").value="";
  addCaseRecommendation(text);
});
$("recNew").addEventListener("keydown",event=>{if(event.key==="Enter")$("recAdd").click();});
