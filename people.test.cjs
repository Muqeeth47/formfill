// People: separate answers, files and choices, safe across windows, older builds and backups.
const {chromium}=require(process.env.PW||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=require('node:http').createServer((q,r)=>{
 const f=path.join('dastavez',q.url.split('?')[0]);
 if(q.url!=='/form'&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');return r.end(fs.readFileSync(f));}
 r.setHeader('Content-Type','text/html');r.end('<title>Any form</title><label>Full name<input name=a></label><label>City<input name=b></label><label>GPA<input name=c></label>');});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port,tmp=fs.mkdtempSync(path.join(require('os').tmpdir(),'dastavez-people-')),dir=path.join(tmp,'ext');
 require('child_process').execFileSync('python',['-m','zipfile','-e','dastavez/Dastavez-Chrome.zip',dir]);
 const manifest=require(path.join(dir,'manifest.json'));manifest.host_permissions=['http://127.0.0.1/*'];fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest));
 const context=await chromium.launchPersistentContext(path.join(tmp,'p'),{executablePath:process.env.FULL_CHROME,headless:true,args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
 context.setDefaultTimeout(8000);const errors=[];let p;
 try{
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),page=new URL('popup.html',worker.url()).href;
  const form=await context.newPage();await form.goto(base+'/form');
  const tabId=await worker.evaluate(async u=>(await chrome.tabs.query({url:u}))[0].id,base+'/form');
  const open=async(url=page+'?tab='+tabId)=>{const x=await context.newPage();x.on('pageerror',e=>errors.push(e.message));x.on('dialog',d=>d.accept().catch(()=>{}));await x.goto(url);await x.waitForSelector('#desk:not([hidden])');return x;};
  const stored=()=>p.evaluate(()=>new Promise(d=>{const r=indexedDB.open('dastavez');r.onsuccess=()=>{const q=r.result.transaction('local').objectStore('local').get('desk');q.onsuccess=()=>d(q.result.plain);};}));
  const tab=(x,name)=>x.locator('nav button',{hasText:name}).click();
  const set=async(x,name,value)=>{await x.fill('#search',name);await x.getByLabel(name,{exact:true}).first().fill(value);};
  const saved=x=>x.locator('#status').filter({hasText:'answers on this device'}).waitFor();
  const add=async(x,name,copy)=>{await x.selectOption('#person',{value:'+'});await x.fill('#personName',name);if(copy)await x.check('#personCopy');await x.click('#personSave');};
  const pick=async(x,name)=>{await x.selectOption('#person',{label:name});await x.waitForFunction(n=>personName(data)===n,name);};
  p=await open();
  assert.deepEqual(await p.locator('#person option').allTextContents(),['Me','+ Add a person','Rename Me']);
  await tab(p,'Details');await set(p,'Full name','Asha Rao');await set(p,'City','Kurnool');await p.click('#detailsForm .key');await saved(p);
  // Names are needed and cannot repeat.
  await add(p,'  ');assert.match(await p.textContent('#personError'),/Type a name first/);
  await p.fill('#personName','me');await p.click('#personSave');assert.match(await p.textContent('#personError'),/already have/);await p.click('#personCancel');
  assert.equal(await p.inputValue('#person'),'me');
  // Brother starts empty except for the address he shares.
  await add(p,'Brother',true);await p.waitForFunction(()=>personName(data)==='Brother');
  assert.deepEqual(await p.evaluate(()=>answersFor(data,4).map(a=>[a.name,a.value])),[['City','Kurnool']]);
  await set(p,'Full name','Ravi Rao');await set(p,'GPA','8.1');await p.click('#detailsForm .key');await saved(p);
  await p.evaluate(()=>commit(v=>{v.docs.push({id:'b1',kind:'Resume',name:'ravi.pdf',type:'application/pdf',data:btoa('%PDF')});}));
  await add(p,'Mother');await p.waitForFunction(()=>personName(data)==='Mother');
  assert.equal(await p.evaluate(()=>answersFor(data,4).length+data.docs.length),0);
  // Filling uses only the chosen person.
  const fill=async(name,want)=>{await form.reload();await pick(p,name);await tab(p,'Fill');await p.waitForSelector('.field');await p.click('#apply');await p.locator('#status').filter({hasText:/filled/}).waitFor();
   assert.deepEqual(await form.evaluate(()=>[...document.querySelectorAll('input')].map(x=>x.value)),want);};
  await fill('Brother',['Ravi Rao','Kurnool','8.1']);await fill('Me',['Asha Rao','Kurnool','']);
  await tab(p,'Files');await p.locator('#desk>article:not([hidden]) select').first().selectOption('Resume');assert.ok(!(await p.innerText('#desk>article:not([hidden])')).includes('ravi.pdf'));
  await pick(p,'Brother');await p.locator('#desk>article:not([hidden]) select').first().selectOption('Resume');await p.getByText('ravi.pdf').first().waitFor();
  // Stored so earlier builds still see the first person at the top.
  let now=await stored();assert.deepEqual(Object.fromEntries(now.shared),{'Full name':'Asha Rao',City:'Kurnool'});assert.equal(now.main,undefined);assert.equal(now.people.length,2);
  // Two windows on different people, saving in turn.
  const q=await open();await pick(q,'Me');await pick(p,'Brother');await tab(p,'Details');await tab(q,'Details');
  await set(p,'City','Pune');await set(q,'City','Delhi');await p.click('#detailsForm .key');await saved(p);await q.click('#detailsForm .key');await saved(q);
  const city=async()=>{const v=await stored();return [v,...v.people].map(x=>Object.fromEntries(x.shared).City||'');};
  assert.deepEqual(await city(),['Delhi','Pune','']);
  assert.equal(await p.evaluate(()=>personName(data)),'Brother');
  // Rename, then remove while the other window has unsaved edits for the same person.
  await p.selectOption('#person',{value:'~'});await p.fill('#personName','Ravi');await p.click('#personSave');await q.waitForFunction(()=>data.people.some(x=>x.name==='Ravi'));
  await pick(q,'Ravi');await tab(q,'Details');await set(q,'City','Wrong place');
  await p.selectOption('#person',{value:'~'});await p.click('#personRemove');await p.locator('#status').filter({hasText:'Removed Ravi'}).waitFor();
  await q.waitForFunction(()=>typeof data!=='undefined'&&data&&data.who==='me');
  assert.deepEqual(await city(),['Delhi','']);assert.ok(!JSON.stringify(await stored()).includes('Wrong place'));
  await q.close();
  // Any name works, and any number of people.
  const any=['అమ్మ','Client 7 (Hyderabad)','<b>Neha & Co</b>','constructor','+'];
  for(const name of [...any,...Array.from({length:12},(_,i)=>'Student '+(i+1))]){await add(p,name);await p.waitForFunction(n=>personName(data)===n,name);}
  assert.equal(await p.locator('#person option').count(),21);
  for(const name of any)assert.equal(await p.locator('#person option').filter({hasText:name}).first().textContent(),name);
  await p.evaluate(()=>commit(v=>{Vault.focus(v,'me');v.people=v.people.filter(x=>x.name==='Mother');}));await p.reload();await p.waitForSelector('#desk:not([hidden])');
  // One encrypted backup holds everyone.
  await pick(p,'Mother');await p.evaluate(()=>commit(v=>{v.shared=[['Full name','Leela Rao']];}));
  const names=await p.evaluate(async()=>{const text=await Vault.protect(data,'test-only phrase 482',true);window.confirm=()=>true;const v=await Vault.restore(text,'test-only phrase 482');const out=[personName(v),Object.fromEntries(v.shared)['Full name']];Vault.focus(v,'me');return [...out,Object.fromEntries(v.shared)['Full name'],v.people.length];});
  assert.deepEqual(names,['Mother','Leela Rao','Asha Rao',1]);
  console.log('People stay separate across filling, windows, removal and backup');
  // Web vault: survives a refresh, nothing moves between tabs, and there is a way home.
  const w=await open(base+'/vault.html');await tab(w,'Details');await set(w,'Full name','Asha Rao');await w.click('#detailsForm .key');await saved(w);
  await add(w,'Brother');await w.waitForFunction(()=>personName(data)==='Brother');await w.reload();await w.waitForSelector('#desk:not([hidden])');
  assert.equal(await w.evaluate(()=>personName(data)),'Brother');await pick(w,'Me');assert.equal(await w.evaluate(()=>answersFor(data,4)[0].value),'Asha Rao');
  for(const [width,height] of [[1280,800],[1440,1000],[768,1024],[390,844],[360,640],[844,390]]){
   await w.setViewportSize({width,height});const seen=new Set();
   for(let i=0;i<4;i++){await w.locator('nav button').nth(i).click();
    seen.add(await w.evaluate(()=>JSON.stringify([...document.querySelectorAll('header,#home,nav,nav button,#person'),[...document.querySelectorAll('#desk>article')].find(a=>!a.hidden)].map((el,n)=>{const r=el.getBoundingClientRect();return el.id==='person'?[r.left,r.top].map(Math.round):[r.left,r.top+scrollY,r.width,r.height].map(Math.round);}))));
    assert.ok(await w.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'sideways scroll '+width);}
   if(seen.size!==1)console.log(width,[...seen]);assert.equal(seen.size,1,'layout moved at '+width+'x'+height);
  }
  await w.click('#home');await w.waitForURL(base+'/index.html');
  assert.deepEqual(errors,[]);console.log('Web vault keeps its details, its layout and a way home');
 }catch(e){if(p&&!p.isClosed())console.log((await p.innerText('body')).slice(0,500),errors);throw e;}
 finally{await context.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
