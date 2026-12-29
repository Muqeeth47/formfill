const {chromium}=require(process.env.PW||'playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
   const p=await browser.newPage();
   await p.setContent('<div id="hint">Given name</div><input aria-labelledby="hint" autocomplete="given-name"><label>State<select><option value="">Select</option><option value="AP">Andhra Pradesh</option></select></label><textarea aria-label="Cover note"></textarea><input type="date" name="dob"><input name="readonly" readonly><input type="hidden" name="hidden"><input name="token" autocomplete="one-time-code"><input name="phone" disabled><input name="saved" value="keep"><label>Town<input id="dynamic"></label><input type="password" name="pwd">');
   await p.addScriptTag({path:'fields.js'});
   const result=await p.evaluate(()=>{
     const scan=siteFields();
     document.getElementById('dynamic').value='typing';
     const changes=scan.fields.map((field,i)=>({field,value:['Asha','Andhra Pradesh','My cover letter','2001-07-01','Overwrite'][i]}));
     const blocked=siteFields(changes,scan.url,'wrong document');
     const fill=siteFields(changes,scan.url,scan.marker);
     return [scan.fields.length,blocked.stale,fill.filled.length,document.querySelector('select').value,document.querySelector('#dynamic').value,sameLabel('First name','given-name'),sameLabel('Last name','family-name')];
   });
   assert.deepEqual(result,[5,true,4,'AP','typing',true,true]);
   console.log('Complex form checks passed.');
 }finally{await browser.close()}
})()
