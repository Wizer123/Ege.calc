/* OpenDocument containers and exam archives, written locally without a dependency.
   Stored (uncompressed) entries keep the mimetype first and make the files usable offline. */
const infoFiles = (() => {
  const encoder = new TextEncoder();
  const bytes = s => typeof s === 'string' ? encoder.encode(s) : s;
  const crcTable = Array.from({length:256}, (_, n) => {
    for (let b=0; b<8; b++) n=(n>>>1) ^ ((n&1) ? 0xedb88320 : 0);
    return n;
  });
  function crc32(data) {
    let n=-1;
    for (const b of data) n=(n>>>8)^crcTable[(n^b)&255];
    return (n^-1)>>>0;
  }
  function join(chunks) {
    const out=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));
    let offset=0;
    for (const part of chunks) {
      out.set(part,offset);
      offset+=part.length;
    }
    return out;
  }
  // ZIP records are little endian, UTF-8 names, method 0 and a fixed DOS date.
  function zip(files) {
    const local=[], central=[];
    let offset=0, size=0;
    for (const file of files) {
      const name=bytes(file.name), data=bytes(file.data), crc=crc32(data);
      const header=new Uint8Array(30);
      const v=new DataView(header.buffer);
      v.setUint32(0,0x04034b50,true);
      v.setUint16(4,20,true);
      v.setUint16(6,0x800,true);
      v.setUint16(12,0x5821,true);
      v.setUint32(14,crc,true);
      v.setUint32(18,data.length,true);
      v.setUint32(22,data.length,true);
      v.setUint16(26,name.length,true);
      const record=new Uint8Array(46);
      const r=new DataView(record.buffer);
      r.setUint32(0,0x02014b50,true);
      r.setUint16(4,20,true);
      record.set(header.subarray(4),6);
      r.setUint32(42,offset,true);
      local.push(header,name,data);
      central.push(record,name);
      offset+=header.length+name.length+data.length;
      size+=record.length+name.length;
    }
    const end=new Uint8Array(22);
    const v=new DataView(end.buffer);
    v.setUint32(0,0x06054b50,true);
    v.setUint16(8,files.length,true);
    v.setUint16(10,files.length,true);
    v.setUint32(12,size,true);
    v.setUint32(16,offset,true);
    return join([...local,...central,end]);
  }

  const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const prolog='<?xml version="1.0" encoding="UTF-8"?>';
  const ns='urn:oasis:names:tc:opendocument:xmlns:';
  function sheet([name,rows]) {
    const cols=rows[0].map((_,j)=>{
      const wide=rows.some(row=>String(row[j]).length>10);
      return `<table:table-column table:style-name="${wide?'long':'normal'}"/>`;
    }).join('');
    const body=rows.map(row=>'<table:table-row>'+row.map(x=>{
      const val=typeof x==='number' ? `office:value-type="float" office:value="${x}"` : 'office:value-type="string"';
      return `<table:table-cell ${val}><text:p>${xml(x)}</text:p></table:table-cell>`;
    }).join('')+'</table:table-row>').join('');
    return `<table:table table:name="${xml(name)}">${cols}${body}</table:table>`;
  }
  function build(source) {
    const {name,sheets,text}=source;
    if (name.endsWith('.txt')) return {name,type:'text/plain;charset=utf-8',data:bytes(text)};
    const kind=sheets?'spreadsheet':'text';
    const type='application/vnd.oasis.opendocument.'+kind;
    const body=sheets?sheets.map(sheet).join(''):text.split('\n').map(p=>`<text:p>${xml(p)}</text:p>`).join('');
    const content=`${prolog}<office:document-content office:version="1.3"
      xmlns:office="${ns}office:1.0" xmlns:table="${ns}table:1.0" xmlns:text="${ns}text:1.0" xmlns:style="${ns}style:1.0">
      <office:automatic-styles>
        <style:style style:name="normal" style:family="table-column"><style:table-column-properties style:column-width="2.6cm"/></style:style>
        <style:style style:name="long" style:family="table-column"><style:table-column-properties style:column-width="5.5cm"/></style:style>
      </office:automatic-styles>
      <office:body><office:${kind}>${body}</office:${kind}></office:body>
    </office:document-content>`;
    const manifest=`${prolog}<manifest:manifest xmlns:manifest="${ns}manifest:1.0" manifest:version="1.3">
      <manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="${type}"/>
      <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
    </manifest:manifest>`;
    return {name,type,data:zip([{name:'mimetype',data:type},{name:'content.xml',data:content},{name:'META-INF/manifest.xml',data:manifest}])};
  }
  function download(file) {
    const a=document.createElement('a');
    const url=URL.createObjectURL(new Blob([file.data], {type:file.type}));
    a.href=url;
    a.download=file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  return {zip,build,download};
})();
if (typeof module !== 'undefined') module.exports = infoFiles;
