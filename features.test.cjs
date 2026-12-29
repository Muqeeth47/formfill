// Vault prompts, timed unlock, drafts, embedded forms and the right-click target.
const {chromium}=require(process.env.PW||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
let other;
const reply=html=>(req,res)=>{res.setHeader('Content-Type','text/html');res.end(html(req));};
const foreign=require('node:http').createServer(reply(()=>'<label>Email<input name=email></label>'));
const server=require('node:http').createServer(reply(req=>req.url==='/inner'
 ?'<label>City<input name=city></label>'
 :'<label>Aadhar No.<input name=uid></label><label>DOB<input name=dob placeholder="DD/MM/YYYY"></label><iframe src="/inner"></iframe><iframe src="http://127.0.0.1:'+other+'/"></iframe>'));
(async()=>{
 await new Promise(r=>foreign.listen(0,'127.0.0.1',r));other=foreign.address().port;
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const tmp=fs.mkdtempSync(path.join(require('os').tmpdir(),'dastavez-features-')),dir=path.join(tmp,'ext');
 require('child_process').execFileSync('python',['-m','zipfile','-e','dastavez/Dastavez-Chrome.zip',dir]);
 const manifest=require(path.join(dir,'manifest.json'));
 assert.ok(manifest.commands._execute_action);
 assert.deepEqual(manifest.permissions,['activeTab','alarms','contextMenus','scripting','storage']);
 manifest.host_permissions=['http://127.0.0.1/*'];
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest));
 const context=await chromium.launchPersistentContext(path.join(tmp,'profile'),{executablePath:process.env.FULL_CHROME,headless:true,args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
 context.setDefaultTimeout(8000);
 const errors=[];
 let p;
 try{
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const form=await context.newPage();
  await form.goto('http://127.0.0.1:'+server.address().port);
  const open=async()=>{
   await p?.close();
   p=await context.newPage();
   p.on('pageerror',e=>errors.push(e.message));
   await p.goto(new URL('popup.html',worker.url()).href);
   await form.bringToFront();
  };
  const tab=name=>p.locator('nav button',{hasText:name}).click();
  const status=text=>p.locator('#status').filter({hasText:text}).waitFor();
  const type=async(name,value)=>{await p.fill('#search',name);await p.getByLabel(name,{exact:true}).fill(value);};
  const save=()=>p.click('#detailsForm .key');
  const session=()=>worker.evaluate(()=>chrome.storage.session.get());
  const settled=async key=>{for(let i=0;i<40;i++){if((await session())[key])return;await new Promise(r=>setTimeout(r,50));}assert.fail('No '+key);};

  await open();await tab('Details');await type('City','Kurnool');
  await settled('draft');await open();await status('unsaved changes are back');
  await p.fill('#search','City');assert.equal(await p.getByLabel('City',{exact:true}).inputValue(),'Kurnool');
  await save();await status('Saved 1');
  assert.ok(!(await session()).draft);
  console.log('Draft survives closing');

  await tab('Details');await type('Aadhaar number','0000 1111 2222');await type('Date of birth','2001-07-04');await save();
  await p.waitForSelector('#guard[open]');
  await p.click('#guardCancel');await status('Not saved');
  assert.equal(await p.evaluate(()=>answersFor(data,0).length),1);
  await save();
  await p.fill('#guardSecret','short');await p.click('#guardForm .key');
  assert.match(await p.textContent('#guardError'),/12 characters/);
  for(const id of ['guardSecret','guardRepeat'])await p.fill('#'+id,'test-only phrase 482');
  await p.click('#guardForm .key');await status('Saved 3');
  assert.ok(await p.evaluate(()=>Vault.encrypted()));
  console.log('Identity details prompt for encryption');

  await open();await p.waitForSelector('#reviewList select');
  assert.equal(await p.isVisible('#unlock'),false);
  const {unlocked}=await session();
  assert.ok(unlocked.until-Date.now()<=15*60000);
  assert.equal((await worker.evaluate(()=>chrome.alarms.getAll())).length,1);
  console.log('Reopens without the passphrase');

  // Two top-level boxes and one same-site embedded box. The other site's email box is excluded.
  assert.equal(await p.locator('#reviewList select').count(),3);
  assert.match(await p.textContent('#reviewList'),/Will enter 04\/07\/2001/);
  assert.deepEqual(await p.locator('#reviewList select').evaluateAll(list=>list.map(x=>x.value)),['text:Aadhaar number','text:Date of birth','text:City']);
  await p.click('#apply');await status('3 of 3');
  const inner=form.frames().find(f=>f.url().endsWith('/inner'));
  assert.deepEqual([await form.inputValue('[name=uid]'),await form.inputValue('[name=dob]'),await inner.inputValue('input')],['0000 1111 2222','04/07/2001','Kurnool']);
  console.log('Same-site embedded form and date format filled');

  await form.reload();await form.click('[name=dob]');
  await worker.evaluate(async url=>{const [t]=await chrome.tabs.query({url:url+'*'});await chrome.storage.session.set({pick:{tabId:t.id,frameId:0,at:Date.now()}});},form.url());
  await open();await p.getByText('Show every field').waitFor();
  assert.equal(await p.locator('#reviewList select').count(),1);
  await p.click('#apply');await status('1 of 1');
  assert.deepEqual([await form.inputValue('[name=uid]'),await form.inputValue('[name=dob]')],['','04/07/2001']);
  console.log('Right-click target fills one box');

  await tab('Details');await type('City','Draft town');await settled('draft');
  assert.ok(!JSON.stringify((await session()).draft).includes('Draft town'));
  await p.click('#lock');await p.waitForSelector('#unlock:not([hidden])');
  assert.ok(!(await session()).unlocked);
  await p.fill('#phrase','test-only phrase 482');await p.click('#unlock button');await status('unsaved changes are back');
  p.once('dialog',d=>d.accept());await tab('Backup');
  await p.selectOption('#keep','0');await p.waitForFunction(()=>data.keep===0&&panel===3);
  await open();await p.waitForSelector('#unlock:not([hidden])');
  // An expired session must ask again even if the timer has not fired.
  await p.fill('#phrase','test-only phrase 482');await p.click('#unlock button');await p.waitForSelector('#desk');
  await tab('Backup');await p.selectOption('#keep','5');await settled('unlocked');
  await worker.evaluate(async()=>{const {unlocked}=await chrome.storage.session.get('unlocked');unlocked.until=1;await chrome.storage.session.set({unlocked});});
  await open();await p.waitForSelector('#unlock:not([hidden])');
  assert.deepEqual(errors,[]);
  console.log('Sealed drafts, lock button, timer choice and expiry passed');
 }catch(e){if(p&&!p.isClosed())console.log((await p.innerText('body')).slice(0,700),errors);throw e;}
 finally{await context.close();server.close();foreign.close();}
})().catch(e=>{console.error(e);process.exit(1)});
