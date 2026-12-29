// Home page race: Dastavez sets a real time first, and the grey guide never sits under typed text.
const {chromium}=require(process.env.PW||'playwright'),assert=require('node:assert/strict'),S=process.env.S;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 const run=async(width,height,mobile)=>{
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile}),p=await context.newPage(),errors=[];
  p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(require('node:url').pathToFileURL(require('node:path').resolve('dastavez/index.html')).href);await p.evaluate(()=>document.fonts.ready);
  const clock=who=>p.textContent('[data-who='+who+'] output'),num=async who=>parseFloat(await clock(who));
  const shot=name=>S?p.screenshot({path:`${S}/race-${mobile?'m':'d'}${name}.png`}):null;
  assert.equal(await clock('bot'),'0.0 s');
  await p.click('#raceGo');await p.waitForFunction(()=>parseFloat(document.querySelector('[data-who=bot] output').textContent)>=.5);
  const early=await num('bot');await p.waitForTimeout(400);assert.ok(await num('bot')>early,'clock runs');assert.equal(await clock('you'),'0.0 s');await shot(1);
  assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('[data-who=bot] output')).backgroundColor),'rgb(255, 206, 50)');
  await p.waitForSelector('.racing');const bot=await clock('bot');assert.ok(parseFloat(bot)>.5);
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#fields input')].map(x=>x.value+x.readOnly)),Array(4).fill('false'));
  // The hidden copy of the typed text is the same string in the same place, so what follows starts after it.
  const look=n=>p.evaluate(n=>{const row=$('fields').children[n],input=row.querySelector('input'),[typed,rest]=row.querySelector('.trace').children,a=getComputedStyle(input),b=getComputedStyle(typed);
   return {same:typed.textContent===input.value&&['fontFamily','fontSize','fontWeight','letterSpacing'].every(k=>a[k]===b[k])&&b.visibility==='hidden',after:!input.value||rest.offsetLeft>=typed.offsetLeft+typed.offsetWidth-1,rest:rest.textContent,wrong:row.classList.contains('wrong')};},n);
  const field=p.locator('#fields input');
  for(const [n,text,rest,wrong] of [[0,'Riya','​',0],[0,'RIYA','​',0],[0,'riya ','Rao',0],[0,'Rxy','iya Rao',1],[1,'14/','June 2001',0],[1,'14june','​',0],[2,'KURN','ool',0],[2,'Karn','urnool',1],[2,'','Kurnool',0],[3,'Designer of many very long things indeed that go past the end','',1]]){
   await field.nth(n).fill(text);const r=await look(n);
   assert.ok(r.same&&r.after,text);assert.equal(r.wrong,!!wrong,text);if(rest!=='​')assert.equal(r.rest,rest,text);
   if(text==='Riya'||text==='RIYA')assert.equal(r.rest,' Rao');if(text==='14june')assert.equal(r.rest,' 2001');
  }
  await field.nth(3).fill('Desi');await field.nth(2).fill('KURN');await field.nth(1).fill('14/06');await field.nth(0).fill('Riya');await shot(2);
  assert.ok(await num('you')>0);assert.equal(await clock('bot'),bot);
  for(const [n,text] of ['riya rao','14 june 2001','KURNOOL','designer'].entries())await field.nth(n).fill(text);
  await p.locator('#raceText').filter({hasText:/faster|won|heat/}).waitFor();assert.equal(await clock('bot'),bot);await p.waitForFunction(()=>{const r=$('race').getBoundingClientRect();return r.top>=-1&&r.bottom<=innerHeight+1;});assert.equal(await p.locator('.trace,.wrong').count(),0);await shot(3);
  // Stop, or another control, in either half leaves a clean form.
  await p.click('#raceGo');await p.waitForTimeout(300);await p.click('#raceGo');await p.waitForTimeout(1200);
  assert.deepEqual(await p.evaluate(()=>[[...document.querySelectorAll('#fields input')].map(x=>x.value+x.readOnly).join(),$('raceGo').textContent,document.querySelectorAll('.racing').length]),['false,false,false,false','Race again',0]);
  await p.click('#raceGo');await p.waitForSelector('.racing');await p.locator('nav button').nth(1).click();assert.equal(await p.locator('.trace').count(),0);
  await p.click('#fill');await p.waitForSelector('#stamp:not([hidden])');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
  await context.close();
 };
 try{await Promise.all([run(1366,900,false),run(390,844,true)]);console.log('Race passed on computer and phone sizes.');}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
