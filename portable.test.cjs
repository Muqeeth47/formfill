const {chromium}=require(process.env.PW||'playwright'),assert=require('node:assert/strict');
const fs=require('fs'),path=require('path');
const root=path.resolve('dastavez');
const server=require('http').createServer((req,res)=>{
 const file=path.resolve(root,req.url.slice(1));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'application/javascript','.css':'text/css','.woff':'font/woff','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 const p=await browser.newPage();
 const errors=[];
 p.setDefaultTimeout(7000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(/^http/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:'))errors.push(r.url())});
 const host='http://127.0.0.1:'+server.address().port;
 await p.goto(host+'/index.html');
 assert.equal(await p.locator('#install a[download]').count(),2);
 await p.click('.source');
 await p.waitForSelector('#desk');
 const tab=name=>p.locator('nav button').filter({hasText:name}).click();
 await tab('Details');
 console.log('fields',await p.evaluate(()=>catalog.map(group=>Object.values(group).flat().length)));
 for(const [width,height] of [[320,568],[375,667],[390,844],[768,1024],[1366,768]]){
  await p.setViewportSize({width,height});
  const d=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]);
  console.log(width,d);assert.equal(d[0],0);
 }
 await p.click('#detailsForm .key');
 await p.waitForSelector('#fillPage');
 assert.equal(await p.evaluate(()=>data.profiles[0].length),0);
 for(const i of [0,1,2,3]){
  await tab('Details');
  if(i)await p.selectOption('#kind',{index:i});
  await p.waitForFunction(n=>data.active===n,i);
  if(i!==3){
    await p.fill('#search','Email');
    await p.getByLabel('Email',{exact:true}).fill('a'+i+'@example.org');
  }
  await p.click('#add');
  await p.locator('#extras input.fieldName').last().fill('Membership '+i);
  await p.locator('#extras .answer').last().fill('member-'+i);
  await p.click('#detailsForm .key');
  await p.waitForSelector('#fillPage');
  // Email is shared, so each profile stores only its own membership.
  assert.equal(await p.evaluate(n=>data.profiles[n].length,i),1);
  assert.deepEqual(await p.evaluate(()=>data.shared),[['Email','a'+Math.min(i,2)+'@example.org']]);
 }
 await p.reload();await p.waitForSelector('#desk');
 assert.deepEqual(await p.locator('#reviewList textarea').evaluateAll(list=>list.map(x=>x.value)),['a2@example.org','member-3']);
 await tab('Details');await p.click('#filled');
 assert.equal(await p.locator('#rows .entry:visible').count(),2);
 await tab('Files');
 const img=await p.evaluate(async()=>Array.from(new Uint8Array(await(await drawing(portrait,1050,1350,'sample.jpg')).file.arrayBuffer())));
 await p.setInputFiles('#file',{name:'sample.jpg',mimeType:'image/jpeg',buffer:Buffer.from(img)});
 await p.waitForSelector('#records b');
 await tab('Use');await p.click('#reviewList form button.key');
 await p.waitForSelector('#reviewList a[download="photo-350x450.jpg"]');
 assert.deepEqual(errors,[]);
 console.log('Optional profiles, manual file prep and web vault passed');
 }finally{await browser?.close();server.close()}
})()
