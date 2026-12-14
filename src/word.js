function docBodies(){return [...document.querySelectorAll("#docs .docbody")];}

function xmlEsc(s){return String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
const RPR_BASE='<w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
function wrun(text,b,u){
  if(!text)return"";
  const rpr='<w:rPr>'+RPR_BASE+(b?'<w:b/><w:bCs/>':'')+(u?'<w:u w:val="single"/>':'')
    +'<w:color w:val="000000"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>';
  return '<w:r>'+rpr+'<w:t xml:space="preserve">'+xmlEsc(text)+'</w:t></w:r>';
}
function wrunsOf(node,b,u){
  let s="";
  node.childNodes.forEach(n=>{
    if(n.nodeType===3){s+=n.textContent.split("\n").map(text=>wrun(text,b,u)).join('<w:r><w:br/></w:r>');}
    else if(n.nodeType===1){
      const t=n.tagName.toLowerCase();
      if(t==="br"){s+='<w:r><w:br/></w:r>';return;}
      if((t==="div"||t==="p")&&s)s+='<w:r><w:br/></w:r>';
      s+=wrunsOf(n, b||t==="b"||t==="strong", u||t==="u");
    }
  });
  return s;
}
function blocksOf(bodyEl){
  const out=[];
  bodyEl.childNodes.forEach(n=>{
    if(n.nodeType===1&&/^(P|DIV|H[1-6]|LI)$/.test(n.tagName))out.push(n);
    else if(n.nodeType===1&&/^(UL|OL)$/.test(n.tagName))n.querySelectorAll("li").forEach(li=>out.push(li));
    else if((n.nodeType===3&&n.textContent.trim())||(n.nodeType===1&&n.tagName!=="BR")){
      const w=document.createElement("p");w.appendChild(n.cloneNode(true));out.push(w);
    }
  });
  return out;
}
function bodyToWordML(bodyEl,breakBefore,pageIndex){
  if(bodyEl.querySelector(".cap-sheet"))return capriniWord(bodyEl.firstElementChild,breakBefore);
  let out="";
  blocksOf(bodyEl).forEach((p,i)=>{
    const st=(p.getAttribute("style")||"")+";"+(p.getAttribute("align")?"text-align:"+p.getAttribute("align"):"");
    let ppr=(breakBefore&&i===0?'<w:pageBreakBefore/>':'')+'<w:spacing w:before="0" w:after="0" w:line="264" w:lineRule="auto"/><w:ind w:left="-851"/>';
    if(/text-align:\s*center/.test(st))ppr+='<w:jc w:val="center"/>';
    else if(/text-align:\s*right/.test(st))ppr+='<w:jc w:val="right"/>';
    else if(/text-align:\s*justify/.test(st))ppr+='<w:jc w:val="both"/>';
    const logo=p.querySelector("img.clinic-logo");
    let runs=logo?wordPicture(logo,pageIndex):wrunsOf(p,false,false);
    if(!runs)runs='<w:r><w:rPr>'+RPR_BASE+'<w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr><w:t xml:space="preserve"> </w:t></w:r>';
    out+='<w:p><w:pPr>'+ppr+'</w:pPr>'+runs+'</w:p>';
  });
  return out;
}
const OOXML="http://schemas.openxmlformats.org";
function wordPicture(img,pageIndex){
  const w=img.naturalWidth||120,h=img.naturalHeight||72;
  const scale=Math.min(1,120/w,72/h)*9525;
  const cx=Math.max(1,Math.round(w*scale)),cy=Math.max(1,Math.round(h*scale));
  return '<w:r><w:drawing><wp:inline><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+pageIndex+'" name="Логотип"/>'
    +'<a:graphic><a:graphicData uri="'+OOXML+'/drawingml/2006/picture"><pic:pic>'
    +'<pic:nvPicPr><pic:cNvPr id="0" name="Logo"/><pic:cNvPicPr/></pic:nvPicPr>'
    +'<pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
    +'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>'
    +'</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
}
function buildDocxBlob(){
  const bodies=docBodies();
  if(!bodies.length)return null;
  const logo=profile.header.logo;
  const imageType=logo.startsWith("data:image/png")?"png":"jpeg";
  const bodyXml=bodies.map((b,i)=>bodyToWordML(b,i>0,i+1)).join("");
  const documentXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    +'<w:document xmlns:w="'+OOXML+'/wordprocessingml/2006/main"'
    +' xmlns:r="'+OOXML+'/officeDocument/2006/relationships" xmlns:wp="'+OOXML+'/drawingml/2006/wordprocessingDrawing"'
    +' xmlns:a="'+OOXML+'/drawingml/2006/main" xmlns:pic="'+OOXML+'/drawingml/2006/picture">'
    +'<w:body>'+bodyXml
    +'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
    +'<w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1418" w:header="708" w:footer="708" w:gutter="0"/>'
    +'</w:sectPr></w:body></w:document>';
  const contentTypes='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    +'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    +'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    +'<Default Extension="xml" ContentType="application/xml"/>'
    +(logo?'<Default Extension="'+imageType+'" ContentType="image/'+imageType+'"/>':"")
    +'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    +'</Types>';
  const rels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    +'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    +'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    +'</Relationships>';
  const files=[
    {name:"[Content_Types].xml", data:contentTypes},
    {name:"_rels/.rels", data:rels},
    {name:"word/document.xml", data:documentXml}
  ];
  if(logo)files.push(
    {name:"word/media/logo."+imageType,data:Uint8Array.from(atob(logo.split(",")[1]),c=>c.charCodeAt(0))},
    {name:"word/_rels/document.xml.rels",data:'<?xml version="1.0" encoding="UTF-8"?>'
      +'<Relationships xmlns="'+OOXML+'/package/2006/relationships">'
      +'<Relationship Id="rIdLogo" Type="'+OOXML+'/officeDocument/2006/relationships/image" Target="media/logo.'+imageType+'"/>'
      +'</Relationships>'}
  );
  return zipStore(files);
}
const CRC_T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRC_T[(c^u8[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function zipStore(files){
  const enc=new TextEncoder();
  const parts=[],central=[];let off=0;
  const push=u8=>{parts.push(u8);off+=u8.length;};
  const u16=n=>new Uint8Array([n&255,(n>>8)&255]);
  const u32=n=>new Uint8Array([n&255,(n>>8)&255,(n>>16)&255,(n>>24)&255]);
  const now=new Date();
  const dosTime=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
  const dosDate=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
  files.forEach(f=>{
    const name=enc.encode(f.name), data=typeof f.data==="string"?enc.encode(f.data):f.data;
    const crc=crc32(data), hdrOffset=off;
    push(u32(0x04034b50));push(u16(20));push(u16(0x0800));push(u16(0));push(u16(dosTime));push(u16(dosDate));
    push(u32(crc));push(u32(data.length));push(u32(data.length));push(u16(name.length));push(u16(0));
    push(name);push(data);
    central.push({name,crc,size:data.length,offset:hdrOffset});
  });
  const cdStart=off;
  central.forEach(f=>{
    push(u32(0x02014b50));push(u16(20));push(u16(20));push(u16(0x0800));push(u16(0));push(u16(dosTime));push(u16(dosDate));
    push(u32(f.crc));push(u32(f.size));push(u32(f.size));push(u16(f.name.length));
    push(u16(0));push(u16(0));push(u16(0));push(u16(0));push(u32(0));push(u32(f.offset));
    push(f.name);
  });
  const cdSize=off-cdStart;
  push(u32(0x06054b50));push(u16(0));push(u16(0));push(u16(central.length));push(u16(central.length));
  push(u32(cdSize));push(u32(cdStart));push(u16(0));
  return new Blob(parts,{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
}
const SHORT_OP={frontal:"фронтальный лифтинг",smas:"SMAS-лифтинг",platysma:"платизмопластика",temporal:"височный лифтинг",forehead:"лобно-височный лифтинг",bullhorn:"булхорн",
  cheek_lift:"чек-лифтинг",threads:"нити",co2:"CO2-шлифовка",mentoplasty:"ментопластика",
  blef_up:"верхние веки",blef_low:"нижние веки",blef_low_myo:"нижние веки с миопексией",blef_trans:"трансконъюнктивальная блефаропластика",
  pinch:"пинч",canthopexy:"кантопексия",lipofill_eye:"липофилинг",zplasty:"Z-пластика",
  rhino:"риносепто",rhino_rib:"риносепто с ребром",rhino_rev:"ревизия носа",septo:"септопластика",
  aug:"ЭМЖ",mastopexy:"Т-мастопексия",reduction:"редукционная маммопластика",mastopexy_aug:"мастопексия с ЭМЖ",reendo:"реЭМЖ",
  lipofill_breast:"липофилинг МЖ",mastopexy_cv:"циркумвертикальная мастопексия",mastopexy_rib:"мастопексия по Рибейро",
  mastopexy_circ:"циркулярная мастопексия",impl_removal:"удаление имплантов",gynecomastia:"гинекомастия",
  abdomino:"абдоминопластика",otoplasty:"отопластика",labioplasty:"лабиопластика"};
function docxName(c){
  const clean=s=>String(s).replace(/[\\/:*?"<>|\n\r\t]/g," ").replace(/\s+/g," ").trim();
  if(mode==="exam"){const sur=(c.doctors[0].name||"").split(/\s+/)[0];
    const ds=exams.map(e=>{const d=exD(e.date);return d?pad(d.getDate())+"."+pad(d.getMonth()+1):"";}).filter(Boolean).join(", ");
    return clean([c.card,c.fio||"Пациент","осмотр "+ds,/^_+$/.test(sur)?"":sur].filter(Boolean).join(" "))+".docx";}
  const ops=opList(c);
  const sorted=ops;
  let opsTxt=sorted.map(o=>o.key==="lipo"?o.short:o.name).join(", ");
  if(opsTxt.length>140){
    const shorts=sorted.map(o=>o.key==="lipo"?o.short:(SHORT_OP[o.key]||lcFirst((o.label||o.name).replace(/\s*\(.*?\)/g,""))));
    opsTxt=shorts.join(", ");
    if(opsTxt.length>140){const li=sorted.findIndex(o=>o.key==="lipo");if(li>=0)shorts[li]="липосакция";opsTxt=shorts.join(", ");}
    while(opsTxt.length>140&&shorts.length>1){shorts.pop();opsTxt=shorts.join(", ")+" и др.";}
  }
  const surnames=c.doctors.map(d=>d.name.split(/\s+/)[0]).filter(s=>s&&!/^_+$/.test(s)).join(" ");
  return clean([c.card,c.fio||"Пациент",opsTxt,surnames].filter(Boolean).join(" "))+".docx";
}
$("docxBtn").addEventListener("click",()=>{
  const blob=buildDocxBlob();
  if(!blob){toast("Сначала выберите операции","warn");return;}
  const c=collect();
  const fname=docxName(c);
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob); a.download=fname; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  toast("DOCX скачан: "+fname);
});

const stripBg=html=>html.replace(/background(-color)?\s*:[^";]+;?/gi,"");
function markBreak(bodyEl){
  const f=bodyEl.firstElementChild;
  if(f)f.setAttribute("style",PAGE_BREAK+(f.getAttribute("style")||""));
}
function wrapWordHtml(inner){
  return '<!DOCTYPE html><html><head><meta charset="utf-8"></head>'
       +'<body style="font-family:\'Times New Roman\',Times,serif;font-size:11pt;color:#000">'+inner+'</body></html>';
}
function buildWordPayload(){
  const bodies=docBodies();
  if(!bodies.length)return null;
  const inner=bodies.map((b,i)=>{const cl=b.cloneNode(true);if(i>0)markBreak(cl);return stripBg(cl.innerHTML);}).join("");
  return {html:wrapWordHtml(inner), text:bodies.map(b=>b.innerText).join("\n\n")};
}
$("copyAll").addEventListener("click",async()=>{
  const p=buildWordPayload();
  if(!p){toast("Нечего копировать - сначала выберите операции","warn");return;}
  try{
    const item=new ClipboardItem({
      "text/html":new Blob([p.html],{type:"text/html"}),
      "text/plain":new Blob([p.text],{type:"text/plain"})
    });
    await navigator.clipboard.write([item]);
  }catch(e){
    const tmp=document.createElement("div");
    tmp.innerHTML=p.html; tmp.style.position="fixed"; tmp.style.left="-9999px";
    document.body.appendChild(tmp);
    const r=document.createRange(); r.selectNodeContents(tmp);
    const s=getSelection(); s.removeAllRanges(); s.addRange(r);
    document.execCommand("copy"); s.removeAllRanges(); tmp.remove();
  }
  toast("Скопировано - вставляйте в Word (Ctrl+V)");
});
document.addEventListener("copy",e=>{
  const sel=getSelection();
  if(!sel||!sel.rangeCount||sel.isCollapsed)return;
  const r=sel.getRangeAt(0);
  if(!$("docs").contains(r.commonAncestorContainer))return;
  const box=document.createElement("div");
  box.appendChild(r.cloneContents());
  box.querySelectorAll(".doctag").forEach(t=>t.remove());
  box.querySelectorAll(".docbody").forEach((b,i)=>{if(i>0)markBreak(b);});
  e.clipboardData.setData("text/html",wrapWordHtml(stripBg(box.innerHTML)));
  e.clipboardData.setData("text/plain",sel.toString());
  e.preventDefault();
  toast("Выделенное скопировано");
});
$("printBtn").addEventListener("click",()=>{window.print();});
