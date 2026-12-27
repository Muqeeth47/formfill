const portrait = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"350\" height=\"450\" viewBox=\"0 0 140 180\">\n <path fill=\"#f2f3f5\" d=\"M0 0H140V180H0Z\"/>\n <g stroke=\"#15171c\" stroke-width=\"2.4\" stroke-linejoin=\"round\" stroke-linecap=\"round\" fill=\"white\">\n <path fill=\"#15171c\" d=\"M24 139Q12 119 24 92C34 67 14 23 58 14Q100 3 111 43C120 72 109 81 122 111L117 153Z\"/>\n <path d=\"M7 180Q9 145 47 138Q57 136 56 107H85Q82 136 94 138Q133 147 135 180\"/>\n <path d=\"M39 77C24 65 29 100 42 98Q53 124 70 124T99 98C113 98 117 65 102 77L100 58Q78 53 64 34Q61 51 39 62Z\"/>\n <path d=\"M46 71Q53 67 60 71M80 71Q87 67 94 71M69 81L66 93L71 94M60 103Q70 110 80 103M49 80Q54 77 59 80M81 80Q86 77 91 80\" fill=\"none\"/>\n <g fill=\"#15171c\"><ellipse cx=\"54\" cy=\"81\" rx=\"1.6\" ry=\"2.6\"/><ellipse cx=\"86\" cy=\"81\" rx=\"1.6\" ry=\"2.6\"/></g>\n <path d=\"M39 99V106M102 99V106M47 137L70 161L93 137M31 180V168M109 180V168\"/>\n <path stroke=\"white\" stroke-width=\"1\" fill=\"none\" d=\"M32 60Q31 28 57 21M76 23Q100 26 105 52M26 126L30 110M112 127L110 108\"/>\n </g>\n</svg>\n";
// All objects in the practice folder live only for this page session.
const kb = file => (file.size / 1000).toFixed(1) + ' KB';
function canvas(width,height){
  const page = document.createElement('canvas');
  page.width = width;
  page.height = height;
  const ctx = page.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,width,height);
  return ctx;
}
function jpeg(ctx,quality,name){
  return new Promise((resolve,reject) => ctx.canvas.toBlob(blob => {
    if (!blob) return reject(new Error('Could not encode this image.'));
    resolve(new File([blob],name,{type:blob.type}));
  },'image/jpeg',quality));
}
async function drawing(svg,width,height,name){
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const ctx = canvas(width,height);
  ctx.drawImage(img,0,0,width,height);
  return {file:await jpeg(ctx,.99,name),width,height};
}
async function resize(source,{width,height,min,max},name){
  const img = await createImageBitmap(source.file);
  const ctx = canvas(width,height);
  const scale = Math[name==='Signature'?'min':'max'](width/img.width,height/img.height);
  const w = img.width*scale, h = img.height*scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img,(width-w)/2,(height-h)/2,w,h);
  img.close();
  // Keep the highest tested quality inside the portal's decimal KB limits.
  let low=0, high=1, best;
  for(let i=0;i<10;i++){
    const quality = i ? (low+high)/2 : 1;
    const file = await jpeg(ctx,quality,name.toLowerCase()+'-'+width+'x'+height+'.jpg');
    if(file.size>max*1000) high=quality;
    else {
      if(file.size>=min*1000) best=file;
      if(!i) break;
      low=quality;
    }
  }
  if(!best) throw new Error('Outside size range. Adjust limits.');
  return best;
}

// A one-page, ASCII-only PDF for each fictional document, with byte offsets.
function paper(name,lines){
  const content = lines.map((line,i) =>
    'BT /F1 '+(i===0?24:14)+' Tf 54 '+(730-i*42)+' Td ('+line+') Tj ET\n').join('');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+content.length+' >>\nstream\n'+content+'endstream'
  ];
  let pdf='%PDF-1.4\n', table='xref\n0 6\n0000000000 65535 f \n';
  objects.forEach((obj,i)=>{
    table+=String(pdf.length).padStart(10,'0')+' 00000 n \n';
    pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
  });
  pdf+=table+'trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n'+pdf.length+'\n%%EOF\n';
  return {file:new File([pdf],name+'.pdf',{type:'application/pdf'}),lines};
}
function samples(){
  const signature = document.querySelector('.signature svg').cloneNode(true);
  signature.setAttribute('xmlns','http://www.w3.org/2000/svg');
  signature.setAttribute('style','fill:none;stroke:#15171c;stroke-width:2.5;stroke-linecap:round');
  return {
    Photo:drawing(portrait,1050,1350,'portrait.jpg'),
    Signature:drawing(signature.outerHTML,450,162,'signature.jpg'),
    Resume:paper('resume',['Riya Rao','Designer / Kurnool','Portfolio: riya.example','Paper Club - Illustrator','Sample resume']),
    Transcript:paper('transcript',['River College','Riya Rao  /  RC-221','Design studio: A','Typography: A','GPA: 8.7 / 10','Sample transcript']),
    ID:paper('id',['Sample ID','Riya Rao','Paper Club','Illustrator','Not valid for identification']),
    Certificate:paper('certificate',['Certificate of participation','Riya Rao','Paper Club illustration workshop','Sample document'])
  };
}
