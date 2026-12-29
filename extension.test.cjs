const {chromium}=require(process.env.PW||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const server=require('node:http').createServer((req,res)=>{
 res.setHeader('Content-Type','text/html');
 res.end('<form><label>Full name<input></label><label>Town<input></label><label>Existing<input value="keep"></label><label>Photo<input type=file accept="image/jpeg" aria-describedby="size"></label><small id="size">300x400 px under 35 KB</small><input type=password name=password><input type=hidden name=hidden><button>Submit</button></form>');
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const tmp=fs.mkdtempSync(path.join(require('os').tmpdir(),'dastavez-test-'));
 const dir=path.join(tmp,'ext');
 require('child_process').execFileSync('python',['-m','zipfile','-e','dastavez/Dastavez-Chrome.zip',dir]);
 const manifest=require(path.join(dir,'manifest.json'));
 assert.ok(!manifest.host_permissions);
 assert.equal(manifest.action.default_popup,'popup.html');
 // Loopback only. The test worker locates the generated ID after a restart.
 manifest.host_permissions=['http://127.0.0.1/*'];
 manifest.background={service_worker:'qa.js'};
 fs.writeFileSync(path.join(dir,'qa.js'),"importScripts('background.js');");
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest));
 let context,p,form,extensionURL;
 const errors=[];
 async function launch(){
   context=await chromium.launchPersistentContext(path.join(tmp,'profile'),{executablePath:process.env.FULL_CHROME,headless:true,reducedMotion:'reduce',args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
   context.setDefaultTimeout(10000);
   if(!extensionURL){
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
    extensionURL=new URL('popup.html',worker.url()).href;
   }
   form=await context.newPage();
   await form.goto('http://127.0.0.1:'+server.address().port);
   p=await context.newPage();
   p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
   p.on('console',m=>{if(m.type()==='error')console.log(m.text())});
   await p.goto(extensionURL);
   await form.bringToFront();
 }
 const tab=name=>p.getByRole('button',{name,exact:true}).first().click();
 const status=text=>p.locator('#status').filter({hasText:text}).waitFor();
 const secret='test-only phrase 482';
 const unlock=async(pass)=>{await p.fill('#phrase',pass);await p.click('#unlock button')};
 try{
   await launch();
   await tab('Details');
   await p.getByLabel('Legal name',{exact:true}).fill('Asha Rao');
   await p.fill('#search','City');await p.getByLabel('City',{exact:true}).fill('Kurnool');
   await tab('Save details');
   await tab('Files');
   const pic=await p.evaluate(async()=>Array.from(new Uint8Array(await (await drawing(portrait,1050,1350,'photo.jpg')).file.arrayBuffer())));
   for(const name of ['photo.jpg','second.jpg']){
    await p.setInputFiles('#file',{name,mimeType:'image/jpeg',buffer:Buffer.from(pic)});
    await status('Saved '+name);
   }
   await p.getByText('Preview',{exact:true}).first().click();
   await p.waitForSelector('#records img');
   p.once('dialog',d=>d.accept('renamed'));
   await p.getByText('Rename',{exact:true}).last().click();
   await p.getByText('renamed.jpg',{exact:true}).waitFor();
   p.once('dialog',d=>d.accept());
   await p.getByText('Delete',{exact:true}).last().click();
   await p.waitForFunction(()=>document.querySelectorAll('#records>div').length===1);
   await tab('Fill');
   await p.waitForSelector('#reviewList select');
   const menus=p.locator('#reviewList select');
   assert.equal(await menus.count(),3);
   assert.equal(await menus.first().inputValue(),'text:Legal name');
   await menus.nth(1).selectOption('text:City');
   await tab('Prepare files');
   await p.waitForSelector('#copies img',{timeout:30000}); // Background tabs throttle image encoding.
   assert.equal(await form.locator('input').first().inputValue(),'');
   // The form asks for 300 x 400, so the crop is locked to that shape.
   const before=await p.textContent('#copies a');
   await p.getByText('Adjust crop',{exact:true}).click();await p.waitForSelector('#cropper[open]');
   assert.equal(await p.isVisible('#cropShape'),false);
   assert.equal(await p.textContent('#cropSize'),'1013 × 1350 px');
   await p.locator('#cropZoom').fill('2.5');await p.click('#cropDone');
   await p.waitForFunction(text=>{const a=document.querySelector('#copies a');return a&&a.textContent!==text&&document.querySelector('#copies img');},before,{timeout:30000});
   assert.equal(await p.locator('#copies a').getAttribute('download'),'photo-300x400.jpg');
   assert.equal(await p.evaluate(()=>data.docs.length),1);
   await tab('Fill selected');await status('3 of 3');
   assert.equal(await form.locator('input').first().inputValue(),'Asha Rao');
   assert.equal(await form.locator('input').nth(1).inputValue(),'Kurnool');
   assert.equal(await form.locator('input').nth(2).inputValue(),'keep');
   assert.equal(await form.locator('input[type=password]').inputValue(),'');
   assert.equal(await form.locator('input[type=file]').evaluate(el=>el.files[0].name),'photo-300x400.jpg');
   console.log('Real site review, hints and autofill passed');
   await tab('Backup');
   for(const id of ['secret','repeat'])await p.fill('#'+id,secret);
   await p.click('#protect');await status('Encrypted');
   const record=await p.evaluate(async()=>new Promise(resolve=>{
     const r=indexedDB.open('dastavez');
     r.onsuccess=()=>{const q=r.result.transaction('local').objectStore('local').get('desk');q.onsuccess=()=>resolve(q.result)};
   }));
   assert.ok(record.box.cipher&&!JSON.stringify(record).includes('Asha'));
   for(const id of ['secret','repeat'])await p.fill('#'+id,secret);
   const dl=p.waitForEvent('download');
   await p.click('#export');
   const backup=fs.readFileSync(await (await dl).path());
   assert.ok(!backup.includes('Kurnool'));
   await context.close();
   await launch();
   await unlock('invalid');await status('Wrong passphrase');
   await unlock(secret);
   await p.waitForSelector('#reviewList select');
   assert.equal(await p.locator('#reviewList select').nth(1).inputValue(),'text:City');
   await tab('Files');
   assert.equal(await p.locator('#records b').textContent(),'photo.jpg');
   console.log('Restart, encrypted storage, wrong key and learned mapping passed');
   await tab('Backup');await p.fill('#secret',secret);
   const damaged=JSON.parse(backup);damaged.cipher='AAAA'+damaged.cipher.slice(4);
   const restore=buffer=>p.setInputFiles('#backup',{name:'test.dastavez',mimeType:'application/octet-stream',buffer});
   await restore(Buffer.from(JSON.stringify(damaged)));await status('damaged');
   await tab('Details');await p.fill('#search','City');await p.getByLabel('City',{exact:true}).fill('Other');await tab('Save details');
   await tab('Backup');await p.fill('#secret',secret);
   p.once('dialog',d=>d.accept());
   await restore(backup);await status('restored');
   await tab('Details');await p.fill('#search','City');assert.equal(await p.getByLabel('City',{exact:true}).inputValue(),'Kurnool');
   await p.click('#lock');await p.waitForSelector('#unlock');
   assert.deepEqual(errors,[]);
   console.log('Tamper handling, backup restore and lock passed');
 }catch(e){if(p&&!p.isClosed())console.log((await p.innerText('body')).slice(0,600));throw e}
 finally{server.close();await context?.close();}
})()
