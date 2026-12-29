// Everything: fills from all profiles, never guesses between them, never loses an answer.
const {chromium}=require(process.env.PW||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const server=require('node:http').createServer((q,r)=>{r.setHeader('Content-Type','text/html');r.end('<title>Any form</title><label>Full name<input name=a></label><label>Email<input name=b></label><label>LinkedIn<input name=c></label><label>PAN number<input name=d></label><label>GPA<input name=e></label><label>Blood group<input name=f></label><label>Institution<input name=g></label>');});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const tmp=fs.mkdtempSync(path.join(require('os').tmpdir(),'dastavez-master-')),dir=path.join(tmp,'ext'),url='http://127.0.0.1:'+server.address().port+'/';
 require('child_process').execFileSync('python',['-m','zipfile','-e','dastavez/Dastavez-Chrome.zip',dir]);
 const manifest=require(path.join(dir,'manifest.json'));manifest.host_permissions=['http://127.0.0.1/*'];fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest));
 const context=await chromium.launchPersistentContext(path.join(tmp,'p'),{executablePath:process.env.FULL_CHROME,headless:true,args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
 context.setDefaultTimeout(8000);const errors=[];let p;
 try{
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),page=new URL('popup.html',worker.url()).href;
  const form=await context.newPage();await form.goto(url);
  const tabId=await worker.evaluate(async u=>(await chrome.tabs.query({url:u}))[0].id,url);
  const open=async()=>{if(p)await p.close();p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(page+'?tab='+tabId);await p.waitForSelector('#desk:not([hidden])');};
  const stored=()=>p.evaluate(()=>new Promise(d=>{const r=indexedDB.open('dastavez');r.onsuccess=()=>{const q=r.result.transaction('local').objectStore('local').get('desk');q.onsuccess=()=>d(q.result.plain);};}));
  const seed=v=>p.evaluate(v=>new Promise(d=>{const r=indexedDB.open('dastavez');r.onsuccess=()=>{const t=r.result.transaction('local','readwrite');t.objectStore('local').put({revision:5,plain:v},'desk');t.oncomplete=d;};}),v);
  await open();
  assert.equal(await p.inputValue('#kind'),'4');assert.equal(await p.locator('#kind option').first().textContent(),'Everything');
  // A vault from the build before this one, with an answer in every profile and two disagreements.
  const old={version:1,active:1,docs:[],matches:{},shared:[['Full name','Asha Rao'],['Email','asha@example.org']],
   profiles:[[['PAN number','TEST1234'],['Institution','Old School']],[['LinkedIn','in/asha'],['Email','work@example.org']],[['GPA','8.7'],['Institution','River College']],[['Blood group','B+']]]};
  await seed(old);await open();
  assert.equal(await p.inputValue('#kind'),'4');await p.waitForSelector('.field');
  const row=name=>p.locator('.field').filter({has:p.locator('label>span',{hasText:new RegExp('^'+name+'$')})});
  const picked=async name=>row(name).locator('label>select').inputValue();
  assert.deepEqual(await Promise.all(['Full name','LinkedIn','PAN number','GPA','Blood group'].map(picked)),['Full name','LinkedIn','PAN number','GPA','Blood group'].map(n=>'text:'+n));
  assert.equal(await picked('Email'),'text:Email');assert.equal(await picked('Institution'),'');
  assert.match(await p.innerText('#fillSummary'),/6 ready · 1 needs your choice/);
  assert.match(await row('Institution').locator('label>select').textContent(),/Institution \(Government\) · Old School.*Institution \(Academic\) · River College/s);
  assert.match(await row('Email').locator('label>select').textContent(),/Email \(Job\) · work@example\.org/);
  await row('Institution').locator('label>select').selectOption('text:Institution@Academic');
  await p.click('#apply');await p.locator('#status').filter({hasText:'7 of 7 filled'}).waitFor();
  assert.deepEqual(await form.evaluate(()=>[...document.querySelectorAll('input')].map(x=>x.value)),['Asha Rao','asha@example.org','in/asha','TEST1234','8.7','B+','River College']);
  // The choice is remembered, and nothing moved between profiles.
  assert.deepEqual((await stored()).profiles,old.profiles);
  await form.reload();await open();await p.waitForSelector('.field');assert.equal(await picked('Institution'),'text:Institution@Academic');
  // Editing here changes the answer where it is used. Disagreements are locked, not flattened.
  await p.locator('nav button',{hasText:'Details'}).click();
  const field=async name=>{await p.fill('#search',name);return p.getByLabel(name,{exact:true}).first();};
  assert.equal(await (await field('Institution')).evaluate(x=>[x.readOnly,x.value].join()),'true,Old School / River College');
  await (await field('GPA')).fill('9.1');await (await field('Portfolio')).fill('asha.example');await (await field('PAN number')).fill('');
  await p.click('#detailsForm .key');await p.locator('#guard[open]').or(p.locator('#status').filter({hasText:'Saved'})).first().waitFor();
  if(await p.locator('#guard[open]').count())await p.click('#guardSkip');
  await p.locator('#status').filter({hasText:'Saved'}).waitFor();
  const now=await stored();
  assert.deepEqual(now.profiles,[[['Institution','Old School']],[['LinkedIn','in/asha'],['Email','work@example.org'],['Portfolio','asha.example']],[['GPA','9.1'],['Institution','River College']],[['Blood group','B+']]]);
  assert.deepEqual(now.shared,old.shared);
  // Stored so that earlier builds still accept it.
  assert.equal(now.active,0);assert.equal(now.all,true);assert.equal(now.profiles.length,4);
  // Choosing one profile sticks, and shows only that profile.
  await p.locator('nav button',{hasText:'Fill'}).click();await p.selectOption('#kind','2');await p.waitForFunction(()=>data.active===2);await open();
  assert.equal(await p.inputValue('#kind'),'2');assert.equal((await stored()).all,false);
  await form.reload();await p.click('#scan');await p.waitForSelector('.field');assert.equal(await picked('LinkedIn'),'');assert.equal(await picked('Institution'),'text:Institution');
  // Encrypted backup and restore keep every profile.
  await p.selectOption('#kind','4');await p.waitForFunction(()=>data.active===4);
  const again=await p.evaluate(async()=>{const text=await Vault.protect(data,'test-only phrase 482',true);window.confirm=()=>true;const v=await Vault.restore(text,'test-only phrase 482');return [v.active,v.profiles,(await Vault.reload()).active];});
  assert.deepEqual(again,[4,now.profiles,4]);
  // The dropdown works by keyboard and its list stays inside a narrow window.
  await p.setViewportSize({width:360,height:480});await p.locator('nav button',{hasText:'Details'}).click();
  await p.focus('#kind');await p.keyboard.press('Space');await p.waitForTimeout(250);
  const inside=await p.evaluate(()=>[...document.querySelectorAll('#kind option')].map(o=>o.getBoundingClientRect()).filter(r=>r.width).every(r=>r.left>=0&&r.right<=innerWidth));
  assert.ok(inside);await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');await p.waitForFunction(()=>data.active===0);
  assert.deepEqual(errors,[]);
  console.log('Master profile, disagreements, edits, old vaults and backups passed.');
 }catch(e){if(p&&!p.isClosed())console.log((await p.innerText('body')).slice(0,900),errors);throw e;}
 finally{await context.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
