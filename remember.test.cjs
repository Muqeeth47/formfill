// Grouped Fill screen, remembered answers, scopes, and an old vault opened by this build.
const {chromium}=require(process.env.PW||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const server=require('node:http').createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end(`<form>
 <label>Full name<input name=n></label><label>Email<input type=email name=e></label><label>Mobile No.<input name=m></label>
 <label>Contact<input name=c autocomplete=off></label>
 <label>Date of birth<input name=dob placeholder="MM/DD/YYYY"></label><label>Blood group<select name=bg><option value="">Select</option><option>A+</option><option>O+</option></select></label>
 <fieldset><legend>Gender</legend><label><input type=radio name=g value=1>Male</label><label><input type=radio name=g value=2>Female</label></fieldset>
 <label>Aadhaar number<input name=uid></label><label>Hobby<input name=h></label><label>Work mail<input type=email name=w></label><input type=password name=pw></form>`);});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const tmp=fs.mkdtempSync(path.join(require('os').tmpdir(),'dastavez-remember-')),dir=path.join(tmp,'ext');
 require('child_process').execFileSync('python',['-m','zipfile','-e','dastavez/Dastavez-Chrome.zip',dir]);
 const manifest=require(path.join(dir,'manifest.json'));manifest.host_permissions=['http://127.0.0.1/*'];
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest));
 const context=await chromium.launchPersistentContext(path.join(tmp,'profile'),{executablePath:process.env.FULL_CHROME,headless:true,args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
 context.setDefaultTimeout(8000);
 const errors=[];let p;
 try{
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const form=await context.newPage();await form.goto('http://127.0.0.1:'+server.address().port);
  const open=async()=>{await p?.close();p=await context.newPage();await p.setViewportSize({width:390,height:580});p.on('pageerror',e=>errors.push(e.message));await p.goto(new URL('popup.html',worker.url()).href);await form.bringToFront();await p.waitForSelector('#desk:not([hidden])');await p.evaluate(()=>scan());};
  const status=text=>p.locator('#status').filter({hasText:text}).waitFor();
  const summary=text=>p.locator('#fillSummary').filter({hasText:text}).waitFor();
  const tab=name=>p.locator('nav button',{hasText:name}).click();
  const row=name=>p.locator('#reviewList .field').filter({has:p.locator('label:first-child span',{hasText:new RegExp('^'+name+'$')})});
  const entry=name=>row(name).locator('.typed>input,.typed>select,.typed>textarea');
  // A vault exactly as an older build stored it: no shared list, free-text date.
  await open();
  const oldVault={version:1,active:1,docs:[],matches:{},profiles:[[['Legal name','Asha Rao'],['Date of birth','04/07/2001'],['Phone','999']],[['Full name','Asha Rao'],['Phone','999'],['LinkedIn','in/asha']],[],[]]};
  await p.evaluate(plain=>new Promise(done=>{const r=indexedDB.open('dastavez',1);r.onsuccess=()=>{const t=r.result.transaction('local','readwrite');t.objectStore('local').put({plain,revision:3},'desk');t.oncomplete=done;};}),oldVault);
  await open();await summary('4 ready');
  assert.match(await p.textContent('#fillSummary'),/^4 ready · 6 not saved or skipped$/);
  if(process.env.S)await p.screenshot({path:process.env.S+'/fill1.png'});
  // Opening alone must not rewrite the old record.
  assert.equal(await p.evaluate(()=>new Promise(d=>{const r=indexedDB.open('dastavez');r.onsuccess=()=>{const q=r.result.transaction('local').objectStore('local').get('desk');q.onsuccess=()=>d(q.result.revision+':'+!!q.result.plain.shared);}})),'3:false');
  // Old free-text date survives an unrelated edit and save.
  await tab('Details');await p.fill('#search','Date of birth');
  assert.equal(await p.getByLabel('Date of birth',{exact:true}).inputValue(),'04/07/2001');
  await p.fill('#search','City');await p.getByLabel('City',{exact:true}).fill('Kurnool');await p.click('#detailsForm .key');await status('answers on this device');
  assert.equal(await p.evaluate(()=>answersFor(data,0).find(a=>a.name==='Date of birth').value),'04/07/2001');
  console.log('Old vault opens, upgrades and keeps every answer');
  // One profile can differ, then go back.
  await p.selectOption('#kind','1');await p.waitForFunction(()=>data.active===1);
  await tab('Details');await p.fill('#search','Phone');
  const phone=p.locator('.entry').filter({has:p.getByLabel('Phone',{exact:true})});
  await phone.locator('.scope').click();await p.getByLabel('Phone',{exact:true}).fill('111');
  if(process.env.S)await p.screenshot({path:process.env.S+'/fill2.png'});
  await p.click('#detailsForm .key');await status('answers on this device');
  assert.deepEqual(await p.evaluate(()=>[0,1,2].map(i=>answersFor(data,i).find(a=>a.name==='Phone').value)),['999','111','999']);
  await tab('Details');await p.fill('#search','Phone');await phone.locator('.scope').click();
  assert.equal(await p.getByLabel('Phone',{exact:true}).inputValue(),'999');
  await p.click('#detailsForm .key');await status('answers on this device');
  assert.deepEqual(await p.evaluate(()=>data.profiles[1]),[['LinkedIn','in/asha']]);
  console.log('Separate answer for one profile and back again');
  // Type, remember, and decide encryption because of Aadhaar.
  await p.waitForSelector('#reviewList .field');
  await p.getByText('Not saved or skipped',{exact:true}).click();
  await entry('Email').fill('asha@example.org');
  assert.match(await row('Email').locator('.keep').textContent(),/Remember as Email for all profiles/);
  await row('Email').locator('.keep input').check();
  await entry('Blood group').selectOption('O+');await row('Blood group').locator('.keep input').check();
  await entry('Gender').selectOption('Female');await row('Gender').locator('.keep input').check();
  await entry('Hobby').fill('Chess');
  await entry('Work mail').fill('not an email');await row('Work mail').locator('.keep input').check();
  // A bad date stops everything before the page is touched.
  await row('Date of birth').locator('select').selectOption('type');await entry('Date of birth').fill('July');
  await row('Date of birth').locator('.keep input').check();
  assert.match(await row('Date of birth').locator('.keep').textContent(),/Replace saved Date of birth/);
  await p.click('#apply');await status('as MM/DD/YYYY');assert.equal(await form.inputValue('[name=e]'),'');
  await entry('Date of birth').fill('07/04/2001');
  if(process.env.S)await p.screenshot({path:process.env.S+'/fill3.png',fullPage:true});
  await p.click('#apply');await status('Remembered 4');
  const page=await form.evaluate(()=>Object.fromEntries(new FormData(document.forms[0])));
  assert.deepEqual([page.n,page.e,page.m,page.dob,page.bg,page.g,page.h,page.w,page.pw],['Asha Rao','asha@example.org','999','07/04/2001','O+','2','Chess','','']);
  const now=await p.evaluate(()=>({shared:Object.fromEntries(data.shared),own:Object.fromEntries(data.profiles[1])}));
  assert.equal(now.shared.Email,'asha@example.org');assert.equal(now.shared['Date of birth'],'2001-07-04');assert.equal(now.shared.Gender,'Female');
  assert.deepEqual(now.own,{LinkedIn:'in/asha','Blood group':'O+'});
  assert.ok(!JSON.stringify(now).includes('Chess')&&!JSON.stringify(now).includes('not an email'));
  await summary('filled');assert.equal(await entry('Work mail').inputValue(),'not an email');
  console.log('Typed answers fill, and only ticked ones are kept');
  await entry('Aadhaar number').fill('0000 1111');await row('Aadhaar number').locator('.keep input').check();
  await entry('Work mail').fill('');await p.click('#apply');await p.waitForSelector('#guard[open]');
  await p.click('#guardCancel');await status('Nothing was remembered');
  assert.equal(await form.inputValue('[name=uid]'),'0000 1111');assert.ok(!JSON.stringify(await p.evaluate(()=>data)).includes('0000 1111'));
  // Next time those answers are ready.
  await form.reload();await open();await p.waitForSelector('#reviewList .field');
  assert.equal(await row('Email').locator('select').first().inputValue(),'text:Email');
  assert.equal(await row('Blood group').locator('select').first().inputValue(),'text:Blood group');
  assert.match(await row('Date of birth').textContent(),/Will enter 07\/04\/2001/);
  console.log('Remembered answers are ready next time');
  // Old encrypted backup, sealed without a shared list.
  const backup=await p.evaluate(async old=>Vault.protect(old,'old backup phrase',true),oldVault);
  await tab('Backup');await p.fill('#secret','old backup phrase');p.once('dialog',d=>d.accept());
  await p.setInputFiles('#backup',{name:'old.dastavez',mimeType:'application/octet-stream',buffer:Buffer.from(backup)});await status('restored');
  assert.deepEqual(await p.evaluate(()=>answersFor(data,2).map(a=>a.name).sort()),['Date of birth','Full name','Phone']);
  assert.deepEqual(errors,[]);console.log('Old encrypted backup restored');
 }catch(e){if(p&&!p.isClosed())console.log((await p.innerText('body')).slice(0,900),errors);throw e;}
 finally{await context.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
