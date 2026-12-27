const {chromium}=require(process.env.PW||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
 const p=await browser.newPage({reducedMotion:'reduce'});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',msg=>{if(msg.type()==='error') console.log(msg.text())});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 p.setDefaultTimeout(6000);
 await p.goto(require('url').pathToFileURL(require('path').resolve('index.html')).href);
 await p.click('#edit');
 await p.locator('#profileRows input').first().fill('Asha');
 await p.click('#details button.key');
 await p.click('#requirement');
 await p.click('#settings');
 await p.fill('#width','300');await p.fill('#height','400');
 await p.fill('#min','0');await p.fill('#max','30');
 await p.click('#sizes .key');await p.click('#use');
 await p.waitForSelector('#stamp');
 assert.equal(await p.inputValue('#field-0'),'Asha');
 assert.equal(await p.inputValue('#field-1'),'');
 const photo=await p.$eval('#attachments',async el=>{
   const f=el.files[0], img=await createImageBitmap(f);return [img.width,img.height,f.size];
 });
 assert.deepEqual(photo.slice(0,2),[300,400]);assert.ok(photo[2]<=30000);
 await p.click('#reset');
 await p.locator('nav button').nth(1).click();
 await p.click('#requirement');
 const input=await p.evaluate(async()=>{
   const ctx=canvas(1100,1400);
   const raw=ctx.getImageData(0,0,1100,1400);
   for(let i=0;i<raw.data.length;i+=4)raw.data[i]=raw.data[i+1]=raw.data[i+2]=145+Math.random()*110;
   ctx.putImageData(raw,0,0);
   const pages=[];
   for(let i=0;i<2;i++){
     ctx.fillStyle=i?'blue':'red';ctx.fillRect(0,0,280,280);
     const image=await jpeg(ctx,.99,'scan.jpg');
     pages.push({image,w:550,h:700,width:1100,height:1400});
   }
   const file=assemblePDF(pages);
   const dt=new DataTransfer();dt.items.add(file);
   const upload=document.getElementById('upload');
   upload.files=dt.files;upload.dispatchEvent(new Event('change'));
   return file.size;
 });
 console.log('PDF source',input);
 assert.ok(input>2000000);
 await p.waitForFunction(()=>document.getElementById('spec').textContent.includes('2 pp')||document.getElementById('spec').textContent.startsWith('Try'));
 console.log(await p.innerText('#spec'));
 assert.match(await p.innerText('#spec'),/2 pp/);
 p.once('dialog',d=>d.dismiss());
 await p.click('#use');
 assert.ok(await p.isVisible('#drawer'));
 p.once('dialog',d=>d.accept());
 await p.click('#use');await p.waitForSelector('#stamp',{timeout:20000});
 const result=await p.$eval('#attachments',async el=>{
   const file=el.files[0];
   return readPDF(file,async pdf=>{
     const colors=[];
     for(let n=1;n<=pdf.numPages;n++){
       const {ctx}=await renderPage(await pdf.getPage(n),300);
       colors.push(Array.from(ctx.getImageData(10,10,1,1).data));
     }
     return {size:file.size,colors};
   });
 });
 console.log(result);
 assert.ok(result.size<2000000 && result.colors.length===2 && result.colors[0][0]>200 && result.colors[1][2]>200);
 await p.click('#reset');await p.click('#requirement');
 await p.setInputFiles('#upload',{name:'bad.pdf',mimeType:'application/pdf',buffer:Buffer.from('invalid')});
 await p.waitForFunction(()=>document.getElementById('spec').textContent.includes('valid PDF'));
 assert.deepEqual(errors,[]);
 console.log('Offline processing passed');
 }finally{await browser.close()}
})()
