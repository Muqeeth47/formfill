// Day, month and year dropdowns are offered as one date and filled together.
const {chromium}=require(process.env.PW||'playwright'),assert=require('node:assert/strict');
const names='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const list=(name,first,items,extra='')=>`<select name="${name}" ${extra}>${first===null?'':`<option value="0">${first}</option>`}${items.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select>`;
const run=(a,b,f=n=>[n,n])=>Array.from({length:b-a+1},(_,n)=>f(a+n));
const pad=n=>[n,String(n).padStart(2,'0')];
const day=(n='dd',f='Day',x)=>list(n,f,run(1,31),x),mon=(n='mm',f='Month')=>list(n,f,run(1,12,k=>[k,names[k-1]])),yr=(n='yy',f='Year')=>list(n,f,run(1950,2012).reverse());
const cases=[
 ['RoboForm order',`<div class=row><div>Date Of Birth</div><div>${mon('66mm')}${day('67dd')}${yr('68yy')}</div></div>`,'Date Of Birth',['6','14','2001']],
 ['day first, inline',`Date of birth: ${day()} ${mon()} ${yr()}<br>City <input name=c>`,'Date of birth',['14','6','2001']],
 ['year first',`<p>DOB</p>${yr()}${mon()}${day()}`,'DOB',['2001','6','14']],
 ['fieldset with part labels',`<fieldset><legend>Date of birth *</legend><label>Day ${day()}</label><label>Month ${mon()}</label><label>Year ${yr()}</label></fieldset>`,'Date of birth',['14','6','2001']],
 ['part labels inside a row',`<div><div>Passport issue date</div><div><label>Day ${day()}</label><label>Month ${mon()}</label><label>Year ${yr()}</label></div></div>`,'Passport issue date',['14','6','2001']],
 ['only the names say birth',`${day('birth_day','DD')}${mon('birth_month','MM')}${yr('birth_year','YYYY')}`,'Date of birth',['14','6','2001']],
 ['numbers with leading zeros',`<div>Date of birth</div>${list('d','DD',run(1,31,pad))}${list('m','MM',run(1,12,pad))}${yr()}`,'Date of birth',['14','6','2001']],
 ['months counted from zero',`<div>Date of birth</div>${day()}${list('m',null,run(0,11,k=>[k,names[k]]))}${yr()}`,'Date of birth',['14','5','2001']],
 ['months in Hindi',`<div>Date of birth</div>${day()}${list('m','माह',run(1,12,k=>[k,'जनवरी फरवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर'.split(' ')[k-1]]))}${yr()}`,'Date of birth',['14','6','2001']],
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const p=await browser.newPage();
  const load=async html=>{await p.setContent('<body><form>'+html+'</form>');await p.addScriptTag({path:'fields.js'});};
  const fill=value=>p.evaluate(value=>{const s=siteFields(),field=s.fields.find(f=>f.parts);if(!field)return null;
   return {labels:s.fields.map(f=>f.label),match:matchField('Date of birth',field),type:field.type,filled:siteFields([{field,value:fitValue(value,field)}],s.url,s.marker).filled.length,values:[...document.querySelectorAll('select')].map(x=>x.value)};},value);
  for(const [name,html,label,values] of cases){
   await load(html);const r=await fill('2001-06-14');
   assert.ok(r,name);assert.equal(r.labels[0],label,name);assert.equal(r.filled,1,name);assert.deepEqual(r.values,values,name);assert.equal(r.type,'date',name);
   assert.equal(r.match>0,/birth|dob/i.test(label),name);
  }
  // An older day-first answer works too.
  await load(cases[0][1]);assert.deepEqual((await fill('14/06/2001')).values,['6','14','2001']);
  // A year the page does not offer, or a word, leaves the lists alone.
  for(const bad of ['1890-06-14','sometime']){await load(cases[0][1]);const r=await fill(bad);assert.equal(r.filled,0);assert.deepEqual(r.values,['0','0','0']);}
  // Pages that rebuild the days for the chosen month.
  await load(cases[0][1]);await p.evaluate(()=>{const [m,d]=document.querySelectorAll('select');m.onchange=()=>{const n=+m.value===6?30:28;d.replaceChildren(new Option('Day','0'),...Array.from({length:n},(_,i)=>new Option(i+1,i+1)));};});
  assert.deepEqual((await fill('2001-06-30')).values,['6','30','2001']);
  await load(cases[0][1]);await p.evaluate(()=>{const [m,d]=document.querySelectorAll('select');m.onchange=()=>{if(+m.value===2)d.options[31].remove(),d.options[30].remove(),d.options[29].remove();};});
  const none=await fill('2001-02-30');assert.equal(none.filled,0);assert.deepEqual(none.values,['0','0','0']);
  // Never overwrite a date someone started, and do not merge unrelated lists.
  await load(cases[0][1]);await p.selectOption('select >> nth=0','3');assert.equal(await fill('2001-06-14'),null);
  await load(`<div>Date of birth</div>${mon()}${yr()}<input name=x>${day()}`);assert.equal(await fill('2001-06-14'),null);
  // Card expiry stays out, two dates stay separate.
  await load(`<div><span>Card Expiration Date</span>${mon('ccexp_mm')}${day('ccexp_dd')}${yr('ccexp_yy')}</div>`);assert.deepEqual(await p.evaluate(()=>siteFields().fields.length),0);
  await load(`<div><b>Date of birth</b>${day('a')}${mon('b')}${yr('c')}</div><div><b>Joining date</b>${day('d')}${mon('e')}${yr('f')}</div>`);
  assert.deepEqual(await p.evaluate(()=>siteFields().fields.map(f=>f.label)),['Date of birth','Joining date']);
  console.log('Three-part dates passed: '+cases.length+' layouts and 9 edge cases.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
