const {chromium}=require(process.env.PW||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const tmp=fs.mkdtempSync(path.join(require('os').tmpdir(),'desk-toolbar-'));
const dir=path.join(tmp,'ext');
require('child_process').execFileSync('python',['-m','zipfile','-e','dastavez/Dastavez-Chrome.zip',dir]);
const manifest=require(path.join(dir,'manifest.json'));
manifest.background={service_worker:'test-worker.js'};
fs.writeFileSync(path.join(dir,'test-worker.js'),"importScripts('background.js');");
fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest));
(async()=>{
 const ctx=await chromium.launchPersistentContext(path.join(tmp,'profile'),{headless:true,executablePath:process.env.FULL_CHROME,args:['--disable-extensions-except='+dir,'--load-extension='+dir],viewport:{width:1280,height:800}});
 try{
   const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:12000});
   const page=await ctx.newPage();
   await page.goto(require('url').pathToFileURL(path.resolve('dastavez/index.html')).href);
   const result=await worker.evaluate(async()=>{
     try{
       const [tab]=await chrome.tabs.query({active:true});
       await Promise.all([openFor(tab),openFor(tab)]);await openFor(tab);
       return (await chrome.windows.getAll({populate:true,windowTypes:['popup']})).map(w=>w.tabs[0].url||w.tabs[0].pendingUrl);
     }catch(e){return e.message}
   });
   console.log('Movable window',result);
   const tab=await ctx.newPage();
   tab.on('pageerror',console.log);tab.on('console',m=>console.log(m.text()));tab.setDefaultTimeout(6500); await tab.goto(new URL('popup.html',worker.url()).href);
   console.log(tab.url(),await tab.innerText('body'));await tab.getByText('Details',{exact:true}).click();
   await tab.getByLabel('Full name',{exact:true}).fill('Riya Rao');
   await tab.getByLabel('First name',{exact:true}).fill('Riya');
   await tab.getByLabel('Last name',{exact:true}).fill('Rao');
   await tab.locator('#filled').click();
   // Store image: the captured Fill screen in store/shot.html, at the size the Chrome Web Store asks for.
   await page.setViewportSize({width:1280,height:800});
   await page.goto(require('url').pathToFileURL(path.resolve('store/shot.html')).href);
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
   await page.screenshot({path:'store/details.png'});
   assert.ok(Array.isArray(result)&&result.length===1&&/\/popup\.html\?tab=\d+$/.test(result[0]));
 }finally{await ctx.close();}
})();


