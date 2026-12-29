// Full-tab view. Uses a real toolbar trigger, so only activeTab grants access.
const {chromium}=require(process.env.PW||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const page=(q,r)=>{r.setHeader('Content-Type','text/html');r.end('<title>Form</title><label>City<input name=city></label><label>Email<input name=email></label>');};
const one=require('node:http').createServer(page),two=require('node:http').createServer(page);
(async()=>{
 for(const s of [one,two])await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+one.address().port+'/',other='http://localhost:'+two.address().port+'/';
 const tmp=fs.mkdtempSync(path.join(require('os').tmpdir(),'dastavez-detached-')),dir=path.join(tmp,'ext');
 require('child_process').execFileSync('python',['-m','zipfile','-e','dastavez/Dastavez-Chrome.zip',dir]);
 assert.ok(!require(path.join(dir,'manifest.json')).host_permissions);
 const context=await chromium.launchPersistentContext(path.join(tmp,'profile'),{executablePath:process.env.FULL_CHROME,headless:true,args:['--disable-extensions-except='+dir,'--load-extension='+dir,'--enable-unsafe-extension-debugging']});
 context.setDefaultTimeout(8000);
 const errors=[];let p;
 try{
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const id=new URL(worker.url()).host;
  const form=await context.newPage();await form.goto(url);await form.bringToFront();
  const cdp=await context.newCDPSession(form);
  const {targetInfo}=await cdp.send('Target.getTargetInfo');
  const browser=await context.browser().newBrowserCDPSession();
  const {targetInfos}=await browser.send('Target.getTargets',{filter:[{type:'tab'}]});
  const target=targetInfos.find(t=>t.url===url)||targetInfo;
  const trigger=()=>browser.send('Extensions.triggerAction',{id,targetId:target.targetId});
  const tabId=await worker.evaluate(async()=>(await chrome.tabs.query({active:true}))[0].id);
  const denied=await worker.evaluate(id=>chrome.scripting.executeScript({target:{tabId:id},func:()=>1}).then(()=>'allowed',()=>'denied'),tabId);
  assert.equal(denied,'denied');
  // The toolbar button opens one window with its own title bar, however often it is clicked.
  const shown=context.waitForEvent('page');await trigger();p=await shown;
  p.on('pageerror',e=>errors.push(e.message));
  await p.waitForSelector('#desk:not([hidden])');assert.equal(new URL(p.url()).search,'?tab='+tabId);
  const boxes=()=>worker.evaluate(async()=>(await chrome.windows.getAll({windowTypes:['popup']})).length);
  assert.equal(await boxes(),1);await trigger();await p.waitForTimeout(400);assert.equal(await boxes(),1);
  await p.locator('nav button',{hasText:'Files'}).click();
  const tab=name=>p.locator('nav button',{hasText:name}).click();
  const has=(sel,text)=>p.locator(sel).filter({hasText:text}).waitFor();
  await p.waitForSelector('#cabinet:not([hidden])');
  const heading=text=>p.locator('#source').filter({hasText:text}).waitFor();
  const title=re=>p.waitForFunction(s=>new RegExp(s).test(document.title),re);
  await heading('Filling: Form');await heading('127.0.0.1');await title('^\\d+ · Form \\| Dastavez$');
  await form.evaluate(()=>document.title='Visa \u202e application');await title('· Visa application \\|');
  await form.evaluate(()=>document.title='');await title('· 127\\.0\\.0\\.1');
  assert.equal(await p.isVisible('#detach'),true);assert.ok(!/another window/.test(await p.innerText('#source')));
  // Drag and drop
  await p.evaluate(async()=>{const {file}=await drawing(portrait,300,400,'dropped.jpg');const t=new DataTransfer();t.items.add(file);document.body.dispatchEvent(new DragEvent('drop',{dataTransfer:t,bubbles:true,cancelable:true}));});
  await has('#status','Saved dropped.jpg');
  await tab('Details');await p.fill('#search','City');await p.getByLabel('City',{exact:true}).fill('Kurnool');await p.click('#detailsForm .key');
  await p.waitForSelector('#reviewList select');
  await p.click('#apply');await has('#status','1 of 1');
  assert.equal(await form.inputValue('[name=city]'),'Kurnool');
  await p.click('#goto');
  assert.equal(await worker.evaluate(async()=>(await chrome.tabs.query({active:true}))[0].id),tabId);
  console.log('Pinned tab filled with activeTab only, files dropped');
  // Reload rescans, but keeps choices already made.
  await form.reload();await p.waitForFunction(()=>document.querySelector('#reviewList select')?.value==='text:City');
  await p.getByText('Not saved or skipped',{exact:true}).click();
  await p.locator('#reviewList .field>label select').nth(1).selectOption('text:City');
  await form.reload();await has('#status','form page changed');
  assert.equal(await p.locator('#reviewList .field>label select').nth(1).inputValue(),'text:City');
  await p.click('#apply');await has('#status','page changed. Scan again');
  await p.click('#scan');await p.waitForSelector('#reviewList select');
  await form.goto(other);await has('#origin','click the Dastavez button there');await heading('No access:');await title('^No access');
  await trigger();await has('#origin','localhost');await heading('Filling: Form');
  console.log('Reload, lost access and regained access handled');
  // The timer locks an open full tab.
  await tab('Backup');for(const x of ['secret','repeat'])await p.fill('#'+x,'test-only phrase 482');await p.click('#protect');await has('#status','Encrypted');
  await worker.evaluate(()=>chrome.storage.session.remove('unlocked'));
  await p.waitForSelector('#unlock:not([hidden])');assert.equal(await p.evaluate(()=>data),null);
  await p.fill('#phrase','test-only phrase 482');await p.click('#unlock button');await p.waitForSelector('#desk:not([hidden])');
  await tab('Fill');await p.waitForSelector('#reviewList select');
  await form.close();await has('#origin','form tab was closed');await heading('Closed: Form');await title('^Closed · Form');
  assert.ok(await p.isDisabled('#apply'));
  if(process.env.S){await tab('Files');await p.setViewportSize({width:1200,height:720});await p.screenshot({path:process.env.S+'/detached.png'});}
  // The popup's own button opens the pinned view beside the form.
  const again=await context.newPage();await again.goto(url);await again.bringToFront();
  const popup=await context.newPage();await popup.goto('chrome-extension://'+id+'/popup.html');await popup.waitForSelector('#detach:not([hidden])');
  await again.bringToFront();
  const opened=context.waitForEvent('page');await popup.evaluate(()=>document.getElementById('detach').click());
  const first=await opened;
  assert.match(first.url(),/popup\.html\?tab=\d+&panel=0$/);
  await first.waitForSelector('#desk:not([hidden])');
  const count=()=>context.pages().filter(x=>x.url().includes('popup.html?tab=')&&!x.isClosed()).length;
  const before=count();
  const repeat=await context.newPage();await repeat.goto('chrome-extension://'+id+'/popup.html');await repeat.waitForSelector('#detach:not([hidden])');
  await again.bringToFront();await repeat.evaluate(()=>document.getElementById('detach').click()).catch(()=>{});
  await first.waitForFunction(()=>!document.hidden);
  assert.equal(count(),before);
  // Two views: own profile, own draft, merged saves.
  first.on('pageerror',e=>errors.push(e.message));
  await p.locator('nav button',{hasText:'Details'}).click();await p.fill('#search','Email');await p.getByLabel('Email',{exact:true}).fill('a@example.org');
  await first.locator('nav button',{hasText:'Details'}).click();await first.fill('#search','Phone');await first.getByLabel('Phone',{exact:true}).fill('99999');await first.click('#detailsForm .key');
  await first.locator('#status').filter({hasText:'Saved'}).waitFor();
  assert.equal(await p.getByLabel('Email',{exact:true}).inputValue(),'a@example.org');
  await p.click('#detailsForm .key');await has('#status','Saved');
  await first.waitForFunction(()=>answersFor(data,0).length===3);
  assert.deepEqual(Object.fromEntries(await first.evaluate(()=>data.shared)),{City:'Kurnool',Phone:'99999',Email:'a@example.org'});
  await first.selectOption('#kind','1');await first.waitForFunction(()=>data.active===1);
  await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>data.active),4);
  await first.click('#lock');await p.waitForSelector('#unlock:not([hidden])');
  console.log('One view per form, merged saves, separate profiles, shared lock');
  assert.deepEqual(errors,[]);
  console.log('Timed lock, closed tab and Open in tab passed');
 }catch(e){if(p&&!p.isClosed())console.log((await p.innerText('body')).slice(0,600),errors);throw e;}
 finally{await context.close();one.close();two.close();}
})().catch(e=>{console.error(e);process.exit(1)});
