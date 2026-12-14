// Read the frozen preview, including its marks, instead of scoring again at export.
function capriniWord(sheet,breakBefore){
  const widths=[6488,700,1450,1000]; // A4 text area in twips
  function paragraph(node,center,first=false){
    const props=(first&&breakBefore?'<w:pageBreakBefore/>':'')+
      '<w:spacing w:before="0" w:after="0" w:line="264" w:lineRule="auto"/>'+
      (center?'<w:jc w:val="center"/>':'');
    return '<w:p><w:pPr>'+props+'</w:pPr>'+wrunsOf(node,node.tagName==="TH",false)+'</w:p>';
  }
  function table(table){
    const borders=["top","left","bottom","right","insideH","insideV"]
      .map(edge=>'<w:'+edge+' w:val="single" w:sz="4" w:color="777777"/>').join("");
    const grid=widths.map(width=>'<w:gridCol w:w="'+width+'"/>').join("");
    let xml='<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders>'+borders+
      '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+grid+'</w:tblGrid>';
    for(const row of table.rows){
      const heading=row.parentNode===table.tHead;
      xml+='<w:tr><w:trPr><w:cantSplit/>'+(heading?'<w:tblHeader/>':'')+'</w:trPr>';
      for(const cell of row.cells){
        const span=cell.colSpan, i=cell.cellIndex;
        const width=widths.slice(i,i+span).reduce((sum,n)=>sum+n,0);
        xml+='<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/>'+
          (span>1?'<w:gridSpan w:val="'+span+'"/>':'')+
          '<w:vAlign w:val="center"/></w:tcPr>'+paragraph(cell,i>0)+'</w:tc>';
      }
      xml+='</w:tr>';
    }
    return xml+'</w:tbl>';
  }
  return [...sheet.children].map((node,i)=>node.tagName==="TABLE"?table(node):paragraph(node,node.style.textAlign==="center",i===0)).join("");
}
