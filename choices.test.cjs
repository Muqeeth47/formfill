const {chromium}=require(process.env.PW||'playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const p=await browser.newPage();
  await p.setContent(`<form>
   <fieldset><legend>Gender</legend><label><input type=radio name=g value=1>Male</label><label><input type=radio name=g value=2 style="opacity:0">Female</label></fieldset>
   <fieldset><legend>Marital status</legend><label><input type=radio name=ms value=s checked>Single</label><label><input type=radio name=ms value=m>Married</label></fieldset>
   <label><input type=checkbox name=relocate>Willing to relocate</label>
   <label><input type=checkbox name=tc>I agree to the terms</label>
   <label><input type=checkbox name=declaration>All details are correct</label>
   <div>Resume <label for=cv style="display:inline-block;padding:4px">Choose file</label><input id=cv name=resume type=file style="display:none"></div>
   <div style="display:none">Later step<input name=later type=file><input type=radio name=hiddenstep></div>
   <label>State<select name=st><option>Select state</option><option>Telangana</option><option>Andhra Pradesh</option></select></label>
   <label>Region<select name=rg><option>महाराष्ट्र</option><option>Goa</option></select></label>
   <label>Born<input name=dob placeholder="DD-MM-YYYY"></label></form>`);
  await p.addScriptTag({path:'fields.js'});
  const out=await p.evaluate(()=>{
   let submits=0,changes=0;
   document.forms[0].onsubmit=e=>{e.preventDefault();submits++};
   document.forms[0].onchange=()=>changes++;
   const scan=siteFields();
   const answers={g:'F',relocate:'Yes',st:'andhra pradesh',dob:fitValue('2001-07-04',scan.fields.find(f=>f.key==='dob'))};
   const set=scan.fields.filter(f=>answers[f.key]).map(field=>({field,value:answers[field.key],file:null}));
   set.push({field:scan.fields.find(f=>f.key==='resume'),value:null,file:{name:'cv.pdf',type:'application/pdf',data:btoa('%PDF-')}});
   const done=siteFields(set,scan.url,scan.marker).filled.length;
   const f=document.forms[0];
   return {fields:scan.fields.map(f=>[f.key,f.label,f.options]),done,submits,changes,g:f.g.value,ms:f.ms.value,relocate:f.relocate.checked,tc:f.tc.checked,st:f.st.value,dob:f.dob.value,cv:f.resume.files[0]?.name};
  });
  assert.deepEqual(out.fields,[['g','Gender','Male / Female'],['relocate','Willing to relocate',''],['resume','resume',''],['st','State',''],['dob','Born','']]);
  assert.deepEqual([out.done,out.submits,out.changes,out.g,out.ms,out.relocate,out.tc,out.st,out.dob,out.cv],[5,0,5,'2','s',true,false,'Andhra Pradesh','04-07-2001','cv.pdf']);
  console.log('Radio, checkbox, styled upload and agreement checks passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
