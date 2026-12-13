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
