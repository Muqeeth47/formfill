const {chromium}=require(process.env.PW || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try{
const p=await browser.newPage();
p.on('pageerror',console.error);
await p.goto(require('url').pathToFileURL(require('path').resolve('index.html')).href);
await p.evaluate(()=>document.fonts.ready);
console.log(await p.evaluate(()=>Array.from(document.fonts,f=>f.status)));
for(const [width,height] of [[1280,720],[1440,900],[1024,768],[390,844],[360,640],[320,568],[768,1024],[844,390],[1366,768],[851,501],[601,620],[768,560],[915,412],[375,667]]){
 await p.setViewportSize({width,height});
 const dimensions=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...['nav','.sheet','#fill'].map(s=>{let r=document.querySelector(s).getBoundingClientRect(),a=document.querySelector('section').getBoundingClientRect();return Math.round(Math.min(r.top-a.top,a.bottom-r.bottom))})]); console.log(width,height,dimensions);assert.ok(dimensions.every((v,i)=>i<1?v===0:v>=0));
 if(process.env.PREVIEW && [1280,390,360].includes(width))await p.screenshot({path:require('path').join('.','form'+width+'.png')});
}
for (const tab of await p.locator('nav button').all()){
 await tab.click();await p.fill('#field-0','Edited');await p.click('#fill');
 await p.waitForSelector('#stamp',{timeout:7000}); console.log(await p.locator('#downloads').innerText());assert.equal(await p.inputValue('#field-0'),'Edited');
 assert.ok(await p.inputValue('#field-2'));await p.click('#fill');
 assert.equal(await p.inputValue('#field-2'),'');
}
await p.click('#edit');
assert.deepEqual(await p.locator('#profile').evaluate(d=>{const r=d.getBoundingClientRect();return [r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,d.scrollWidth<=d.clientWidth,[...d.querySelectorAll('input,button')].every(e=>{const b=e.getBoundingClientRect();return b.left>=r.left&&b.right<=r.right&&b.height>=(e.tagName==='INPUT'?44:0);})];}),[true,true,true]);
assert.ok(await p.locator('#profile .key').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight));
await p.click('#closeProfile');
const links=await p.locator('a[href]').evaluateAll(list=>list.map(a=>a.getAttribute('href')));
for(const link of links)if(link.startsWith('#'))assert.equal(await p.locator(link).count(),1,link);
assert.equal(await p.locator('footer .made a').getAttribute('href'),'https://www.wedevit.in/');
assert.equal(await p.locator('footer .made a').textContent(),'DEVIT.');
// The race: Dastavez fills first with the files, then the visitor types.
await p.locator('nav button').first().click();await p.click('#raceGo');await p.waitForSelector('#stamp:not([hidden])',{timeout:12000});await p.waitForSelector('.racing',{timeout:12000});
const answers=['riya rao','14 june 2001','kurnool','designer'];
for(const [i,text] of answers.entries()){await p.waitForFunction(n=>document.activeElement.id==='field-'+n,i);await p.keyboard.type(text);}
await p.locator('#raceText').filter({hasText:/faster|You won|dead heat/}).waitFor({timeout:12000});
assert.match(await p.innerText('.lanes'),/You\s+\d+\.\d s\s+Dastavez\s+\d+\.\d s/);
assert.equal(await p.locator('.trace').count(),0);
await p.click('#raceGo');await p.locator('nav button').nth(1).click();
assert.match(await p.innerText('#raceText'),/stopped/);assert.equal(await p.locator('.trace').count(),0);
// Dropping a paper on the form fills it. Dropping it elsewhere does nothing.
await p.setViewportSize({width:1280,height:720});
const mid=async s=>{const b=await p.locator(s).boundingBox();return [b.x+b.width/2,b.y+b.height/2];};
for(const [to,filled] of [['nav',false],['.sheet',true]]){
 await p.mouse.move(...await mid('.photo'));await p.mouse.down();await p.mouse.move(...await mid(to),{steps:6});await p.mouse.up();
 if(filled)await p.waitForSelector('#stamp',{timeout:9000});else{await p.waitForTimeout(300);assert.ok(await p.isHidden('#stamp'));}
 assert.equal(await p.locator('#drawer').evaluate(d=>d.open),false);
}
assert.equal(await p.locator('#title').innerText(),'Government application');
await p.click('#reset');
console.log('interactions OK')
await p.setViewportSize({width:1280,height:720});
await p.locator('nav button').first().click();
await p.click('.photo');
await p.waitForSelector('#save');
console.log('Original',await p.innerText('#spec'));
assert.ok((await p.innerText('#spec')).includes('1050'));
for (const entry of await p.locator('#list button').all()) {
 await entry.click();
 await p.waitForSelector('#save');
 assert.ok(await p.getAttribute('#save','download'));
}
await p.click('#back');
await p.click('#fill');
await p.waitForSelector('#work');
await p.locator('nav button').nth(1).click();
assert.ok(await p.isHidden('#work'));
await p.emulateMedia({reducedMotion:'reduce'});
for(const [width,height] of [[1280,720],[320,568],[390,844],[844,390]]){
 await p.setViewportSize({width,height});
 await p.locator('nav button').first().click();
 await p.click('#reset');
 await p.click('#requirement');
 await p.waitForSelector('#save');
 if(process.env.PREVIEW && width===390) await p.screenshot({path:'form-files.png'});
 assert.ok(await p.locator('#drawer').evaluate(d=>d.scrollHeight<=d.clientHeight+1 && d.scrollWidth<=d.clientWidth+1));
 await p.click('#use');
 await p.waitForSelector('#stamp',{timeout:3000});
 const details=await p.locator('#attachments').evaluate(async input=>{
   const [photo,sign]=input.files;
   const bitmap=await createImageBitmap(photo);
   return [bitmap.width,bitmap.height,photo.size,sign.type,input.files.length];
 });
 console.log('Attachments',width,details);
 assert.deepEqual(details.slice(0,2),[350,450]);
 assert.ok(details[2]>=20000 && details[2]<=50000);
 assert.deepEqual(details.slice(3),['image/jpeg',2]);
 assert.ok(await p.evaluate(()=>{const r=document.querySelector('.sheet').getBoundingClientRect(),a=document.querySelector('section').getBoundingClientRect();return r.top>=a.top&&r.bottom<=a.bottom&&document.documentElement.scrollWidth<=innerWidth;}));
 if(process.env.PREVIEW && width===1280) await p.screenshot({path:'form-filled.png'});
}
await p.setViewportSize({width:360,height:640});
await p.click('#reset');
await p.click('#open');
const blank=await p.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
await p.setInputFiles('#upload',{name:'blank.png',mimeType:'image/png',buffer:Buffer.from(blank,'base64')});
await p.getByText('blank.png',{exact:true}).waitFor({timeout:3000});
await p.click('#use');
await p.getByText(/Outside limits/).waitFor({timeout:3000});
assert.ok(await p.isHidden('#stamp'));
assert.equal(await p.locator('#attachments').evaluate(el=>el.files.length),0);
await p.click('#reset');
await p.click('#fill');
await p.waitForSelector('#stamp',{timeout:3000});
console.log('Document tests OK');

}finally{await browser.close()}
})()



