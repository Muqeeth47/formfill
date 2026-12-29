const {chromium}=require(process.env.PW||'playwright'),assert=require('node:assert/strict');
const fs=require('fs'),path=require('path'),root=path.resolve('dastavez');
const types={'.html':'text/html;charset=utf-8','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.woff':'font/woff'};
const server=require('http').createServer((q,r)=>{const f=path.resolve(root,q.url.slice(1).split('?')[0]);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){r.writeHead(404);r.end();return;}r.setHeader('Content-Type',types[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const p=await browser.newPage({viewport:{width:390,height:580}});p.setDefaultTimeout(7000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:'+server.address().port+'/vault.html');await p.waitForSelector('#desk:not([hidden])');
  await p.locator('nav button',{hasText:'Files'}).click();
  // Left half red, right half blue, with a green strip along the top.
  const png=await p.evaluate(()=>{const c=canvas(800,400);c.fillStyle='#f00';c.fillRect(0,0,400,400);c.fillStyle='#00f';c.fillRect(400,0,400,400);c.fillStyle='#0f0';c.fillRect(0,0,800,40);return c.canvas.toDataURL('image/png').split(',')[1];});
  await p.setInputFiles('#file',{name:'two.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await p.waitForSelector('#records b');
  const look=i=>p.evaluate(async i=>{const d=data.docs[i],b=await createImageBitmap(fromDoc(d)),c=canvas(b.width,b.height);c.drawImage(b,0,0);const at=(x,y)=>[...c.getImageData(x,y,1,1).data].slice(0,3).map(v=>v>127?1:0).join('');return {name:d.name,w:b.width,h:b.height,left:at(3,b.height>>1),right:at(b.width-4,b.height>>1),top:at(b.width>>1,3)};},i);
  const open=async n=>{await p.locator('#records button',{hasText:/^Crop$/}).nth(n).click();await p.waitForSelector('#cropper[open]');};
  const closed=()=>p.waitForFunction(()=>!document.getElementById('cropper').open);
  const docs=n=>p.waitForFunction(n=>data.docs.length===n,n);
  await open(0);await p.selectOption('#cropShape','1');
  assert.equal(await p.textContent('#cropSize'),'400 × 400 px');
  // Dragging the picture far left reveals its right side, and stops at the edge.
  const b=await p.locator('#cropStage').boundingBox();
  await p.mouse.move(b.x+b.width-10,b.y+50);await p.mouse.down();await p.mouse.move(b.x+5,b.y+50,{steps:4});await p.mouse.up();
  if(process.env.S)await p.screenshot({path:process.env.S+'/crop.png'});
  await p.click('#cropDone');await docs(2);
  assert.deepEqual(await look(1),{name:'two-cropped.png',w:400,h:400,left:'001',right:'001',top:'010'});
  assert.equal((await look(0)).w,800);
  await open(0);await p.click('#cropRotate');assert.equal(await p.textContent('#cropSize'),'400 × 800 px');
  await p.click('#cropReplace');await p.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Saved two.png'));
  const turned=await look(0);assert.deepEqual([turned.name,turned.w,turned.h,turned.right,turned.top],['two.png',400,800,'010','100']);
  // Keyboard: zoom in, move right. Then cancel without saving.
  await open(0);for(let i=0;i<10;i++)await p.keyboard.press('+');
  assert.equal(await p.textContent('#cropSize'),'200 × 400 px');
  await p.keyboard.press('ArrowRight');await p.keyboard.press('Escape');await closed();
  assert.equal(await p.evaluate(()=>data.docs.length),2);assert.equal((await look(0)).h,800);
  for(const [w,h] of [[320,568],[390,844],[1200,720]]){await p.setViewportSize({width:w,height:h});await open(0);
   const r=await p.evaluate(()=>{const c=document.getElementById('cropper');return c.scrollWidth-c.clientWidth;});assert.ok(r<=0,'overflow at '+w);await p.click('#cropCancel');await closed();}
  // Web vault: crop locks to the typed size.
  await p.locator('nav button',{hasText:'Use'}).click();
  await p.locator('#reviewList form button',{hasText:/^Crop$/}).click();await p.waitForSelector('#cropper[open]');
  assert.equal(await p.isVisible('#cropShape'),false);
  for(const [k,v] of [['min',0]])await p.evaluate(([k,v])=>document.querySelector('#reviewList [name='+k+']').value=v,[k,v]);
  await p.click('#cropDone');await p.waitForSelector('#reviewList a[download="photo-350x450.jpg"]');
  assert.deepEqual(errors,[]);console.log('Crop move, zoom, rotate, copy, replace, cancel and web vault passed');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
