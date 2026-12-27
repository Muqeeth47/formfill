const defaults = {
  Photo:{width:350,height:450,min:20,max:50},
  Signature:{width:450,height:162,min:0,max:50},
  PDF:{max:2000}
};
let limits = structuredClone(defaults);
let library;
function loadEngine(){
  // Classic scripts also work when the user opens index.html directly.
  return library ??= Promise.all(['pdf.worker','pdf'].map(name=>new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='vendor/'+name+'.js';
    script.onload=resolve;
    script.onerror=()=>reject(Error('Cannot load the local PDF engine.'));
    document.head.append(script);
  })));
}
async function readPDF(file,visit){
  await loadEngine();
  const data=new Uint8Array(await file.arrayBuffer());
  if(!new TextDecoder().decode(data.subarray(0,1024)).includes('%PDF-')) throw Error('Choose a valid PDF.');
  const task=pdfjsLib.getDocument({data,isEvalSupported:false,useWasm:false,stopAtErrors:true,
    useSystemFonts:true,enableXfa:false,maxImageSize:40000000});
  try{
    const pdf=await task.promise;
    return await visit(pdf);
  }finally{await task.destroy();}
}
async function renderPage(page,edge){
  const box=page.getViewport({scale:1});
  const scale=edge/Math.max(box.width,box.height);
  const viewport=page.getViewport({scale});
  const ctx=canvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
  await page.render({canvasContext:ctx,viewport,background:'white'}).promise;
  return {ctx,w:box.width,h:box.height};
}
async function pdfDocument(file){
  if(file.size>25000000) throw Error('Choose a PDF up to 25 MB.');
  return readPDF(file,async pdf=>{
    if(!pdf.numPages || pdf.numPages>40) throw Error('Choose a PDF of 1–40 pages.');
    const {ctx}=await renderPage(await pdf.getPage(1),360);
    return {file,pages:pdf.numPages,thumb:ctx.canvas.toDataURL(),personal:true};
  });
}
// Each page is one JPEG XObject. ASCII syntax plus binary Blob lengths
// keeps cross-reference offsets exact without base64 or a network service.
function assemblePDF(pages){
  const parts=[], offsets=[0];
  let size=0;
  function add(value){ parts.push(value); size+=typeof value==='string'?value.length:value.size; }
  function object(body){
    const id=offsets.length;
    offsets.push(size);
    add(id+' 0 obj\n');
    for(const part of body) add(part);
    add('\nendobj\n');
  }
  add('%PDF-1.4\n');
  object(['<< /Type /Catalog /Pages 2 0 R >>']);
  object(['<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+3*i)+' 0 R').join(' ')+'] >>']);
  pages.forEach(({w,h,width,height,image},i)=>{
    const id=3+3*i;
    const draw='q '+w+' 0 0 '+h+' 0 0 cm /Scan Do Q\n';
    object(['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Scan '+(id+2)+' 0 R >> >> /Contents '+(id+1)+' 0 R >>']);
    object(['<< /Length '+draw.length+' >>\nstream\n'+draw+'endstream']);
    object(['<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.size+' >>\nstream\n',image,'\nendstream']);
  });
  const xref=size;
  add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(const offset of offsets.slice(1)) add(String(offset).padStart(10,'0')+' 00000 n \n');
  add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new File(parts,'compressed.pdf',{type:'application/pdf'});
}
async function compressPDF(doc,max,active,progress){
  if(doc.file.size<max*1000) return doc.file;
  if(!doc.flatten) throw Error('Allow flattening in My files first.');
  return readPDF(doc.file,async pdf=>{
    if(pdf.isPureXfa || await pdf.getFieldObjects()) throw Error('Use a PDF without forms or signatures.');
    for(const [edge,quality] of [[1920,.87],[1540,.77],[1200,.66],[960,.52],[800,.4]]){
      const pages=[];
      let bytes=0;
      for(let i=1;i<=pdf.numPages;i++){
        if(!active()) throw Error('Stopped.');
        progress('Page '+i+' / '+pdf.numPages+' · '+edge+' px');
        const page=await pdf.getPage(i);
        const {ctx,w,h}=await renderPage(page,edge);
        const image=await jpeg(ctx,quality,'page.jpg');
        pages.push({image,w,h,width:ctx.canvas.width,height:ctx.canvas.height});
        ctx.canvas.width=0;
        page.cleanup();
        bytes+=image.size;
        if(bytes>=max*1000) break;
      }
      if(pages.length===pdf.numPages && bytes<max*1000){
        const file=assemblePDF(pages);
        if(file.size<max*1000) return file;
      }
    }
    throw Error('Outside PDF limit. Raise the maximum.');
  });
}
async function prepare(name,doc,active,progress){
  if(doc.file.type==='application/pdf') return compressPDF(doc,limits.PDF.max,active,progress);
  return resize(doc,limits[name],name);
}
