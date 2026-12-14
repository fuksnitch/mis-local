const caprini=(()=>{
  const page=$("capPage"), date=$("capDate"), timing=$("capTiming");
  const rows=new Map();
  let source, included="", scrollY=0;

  function groupHeading({weight,title}){
    return weight+" "+plural(weight,"балл","балла","баллов")+(title?" · "+title:"");
  }

  function buildTable(){
    for(const group of capriniGroups){
      const {weight,factors}=group;
      const table=document.createElement("table");
      table.innerHTML='<caption>'+groupHeading(group)+'</caption>'+
        '<thead><tr><th>Фактор риска</th><th>У пациента</th><th>Баллы</th></tr></thead>';
      const body=table.createTBody();
      for(const [id,label,hint,unit] of factors){
        const tr=body.insertRow();
        tr.dataset.factor=id;
        tr.innerHTML='<th scope="row"><label for="cap-'+id+'">'+esc(label)+'</label>'+
          (hint?'<small>'+esc(hint)+'</small>':'')+'<span></span></th>'+
          '<td><select id="cap-'+id+'"><option value="">—</option>'+
          (id==="joint"?'<option value="1">Да, сейчас</option><option value="past">Да, ранее</option>':'<option value="1">Да</option>')+
          '<option value="0">Нет</option></select></td><td>—</td>';
        const select=tr.querySelector("select");
        let quantity;
        if(unit){
          quantity=document.createElement("input");
          quantity.type="number";
          quantity.min="1";
          quantity.value="1";
          quantity.setAttribute("aria-label","Количество "+unit+" · "+label);
          quantity.hidden=true;
          tr.cells[1].append(quantity);
          quantity.addEventListener("input",render);
        }
        select.addEventListener("change",()=>{ reconcile(id); render(); });
        rows.set(id,{tr,select,quantity,weight,label});
      }
      $("capFactors").append(table);
    }
  }

  // A manual answer applies to a single age band, mobility period or operation.
  function reconcile(id){
    const select=key=>rows.get(key).select;
    if(select(id).value==="1"){
      for(const group of [["age41","age61","age75"],["minor","major"],["shortRest","rest"]]){
        if(group.includes(id))for(const other of group){
          if(other!==id&&select(other).value==="1")select(other).value="";
        }
      }
      if(id==="bmi40")select("bmi25").value="1";
      if(id==="minor"&&select("long").value==="1")select("long").value="";
      if(id==="long"){
        select("minor").value="";
        select("major").value="1";
      }
    }else{
      if(id==="bmi25"&&select("bmi40").value==="1")select("bmi40").value="";
      if(id==="major"&&select("long").value==="1")select("long").value="";
    }
  }

  function render(){
    const currentJoint=rows.get("joint").select.value==="1";
    const {auto,note}=capriniAuto(source,date.value,timing.value,currentJoint);
    $("capTimeNote").textContent=note;
    let sum=0, pending=0;
    for(const [id,row] of rows){
      const {tr,select,quantity,weight}=row;
      const automatic=auto[id];
      if(automatic)select.value=automatic.count===null?"":String(automatic.count);
      else if(select.disabled)select.value="";
      select.disabled=!!automatic;
      tr.classList.toggle("cap-auto",!!automatic);
      tr.querySelector("span").textContent=automatic?"Авто · "+automatic.note:"";
      let count=select.value===""?null:select.value==="0"?0:1;
      if(quantity){
        quantity.hidden=count!==1;
        if(!quantity.hidden){
          const n=quantity.valueAsNumber;
          count=Number.isSafeInteger(n)&&n>=1?n:null;
        }
      }
      if(count===null)pending++;
      else sum+=count*weight;
      row.points=count===null?"—":String(count*weight);
      row.mark=count===null?"—":select.selectedOptions[0].textContent+(quantity&&count?" × "+count:"");
      row.note=automatic?.note;
      tr.cells[2].textContent=row.points;
      tr.classList.toggle("cap-yes",count>0);
    }
    $("capTotal").textContent="Сумма баллов: "+(sum||!pending?sum:"—");
    $("capPending").textContent=pending?"Без ответа: "+pending+" из "+rows.size:"Все факторы оценены";
    $("capRemove").hidden=!included;
    $("capInclude").textContent=included?"Обновить в комплекте":"Добавить в комплект";
  }

  function snapshot(){
    const title=$("capHeading").textContent;
    const stamp=date.value?fmtDMY(new Date(date.value+"T00:00:00")):"—";
    const heading='<div><b>Дата оценки: </b>'+esc(stamp)+'</div>'+
      '<div><b>ФИО пациента: </b>'+esc(val("fio")||"—")+'</div>'+
      '<div><b>Номер карты: </b>'+esc(val("card")||"—")+'</div>'+
      '<div><b>ФИО врача: </b>'+esc(val("capAssessor")||"—")+'</div>'+
      '<div style="text-align:center"><b>'+title+'</b></div>'+
      '<div>Caprini RAM 2013 · Cronin и соавт., 2019 · DOI 10.1177/1076029619838052</div>';
    let table='<table><thead><tr><th>Фактор риска</th><th>Вес</th><th>Отметка</th><th>Баллы</th></tr></thead><tbody>';
    for(const group of capriniGroups){
      table+='<tr><th colspan="4">'+esc(groupHeading(group))+'</th></tr>';
      for(const [id] of group.factors){
        const {label,weight,mark,points,note}=rows.get(id);
        const factor=label+(note?" · Авто: "+note:"");
        table+='<tr><td>'+esc(factor)+'</td><td>'+weight+'</td><td>'+esc(mark)+'</td><td>'+points+'</td></tr>';
      }
    }
    const total='<div><b>'+esc($("capTotal").textContent)+'</b> · '+esc($("capPending").textContent)+'</div>';
    return docShell(title,'<div class="cap-sheet">'+heading+table+'</tbody></table>'+
      '<div>«—» означает отсутствие ответа. Учтены только подтверждённые факторы.</div>'+total+'</div>');
  }

  function back(){
    document.body.classList.remove("cap-open");
    page.hidden=true;
    window.scrollTo(0,scrollY);
    $("capOpen").focus({preventScroll:true});
  }
  $("capOpen").addEventListener("click",()=>{
    if(!rows.size){
      buildTable();
      date.value=localISO(new Date());
    }
    scrollY=window.scrollY;
    render();
    document.body.classList.add("cap-open");
    page.hidden=false;
    page.scrollTop=0;
    $("capBack").focus({preventScroll:true});
  });
  $("capBack").addEventListener("click",back);
  page.addEventListener("keydown",event=>{if(event.key==="Escape")back();});
  date.addEventListener("input",render);
  timing.addEventListener("change",render);
  function publish(sheet){
    included=sheet;
    $("capStatus").textContent=sheet?"· лист добавлен":"";
    back();
    generate();
  }
  $("capInclude").addEventListener("click",()=>publish(snapshot()));
  $("capRemove").addEventListener("click",()=>publish(""));

  return {
    read(dob,bmi,bmiText,start,end){
      source={dob,bmi,bmiText,start,end};
      if(!page.hidden)render();
    },
    sheets(){return included?[included]:[];},
    reset(){
      included="";
      $("capStatus").textContent="";
      rows.clear();
      $("capFactors").replaceChildren();
      timing.value="";
      date.value="";
      $("capAssessor").value="";
    }
  };
})();
