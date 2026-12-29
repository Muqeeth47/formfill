// Labels as a person sees them, for pages that never link the text to the box.
const {chromium}=require(process.env.PW||'playwright'),assert=require('node:assert/strict');
const cases=[
 ['side by side','<div class=row><div>Title</div><div><input name="01___title"></div></div><div class=row><div>First Name</div><div><input name="02frstname"></div></div>',['Title','First Name']],
 ['table rows','<table><tr><td>Zip:</td><td><input name=q1></td></tr><tr><td>E-mail *</td><td><input name=q2></td></tr></table>',['Zip','E-mail']],
 ['table columns','<table><tr><th>School</th><th>Year</th></tr><tr><td><input name=a1></td><td><input name=a2></td></tr><tr><td><input name=b1></td><td><input name=b2></td></tr></table>',['School','Year','School','Year']],
 ['text above','<p>City</p><input name=x1><p>State</p><input name=x2>',['City','State']],
 ['inline text','First name: <input name=f> Last <b>name</b>: <input name=l><br>Phone<br><input name=p>',['First name','Last name','Phone']],
 ['definition list','<dl><dt>Nationality</dt><dd><input name=n></dd></dl>',['Nationality']],
 ['section heading is not a label','<h3>Contact details</h3><input name=homeEmail><input name="user[last_name]">',['Home email','Last name']],
 ['paragraph is not a label','<p>Fill every box in capital letters.</p><input name=middle_name>',['Middle name']],
 ['linked label wins','<div>Section A</div><label for=z>Town</label><input id=z name=t1>',['Town']],
 ['label of another box','<label for=k1>Street</label><div><input name=pinCode></div><input id=k1>',['Pin code','Street']],
 ['example placeholder','<div>Mobile</div><div><input name=m placeholder="e.g. 98480"></div><div><input name=c placeholder="Company name"></div>',['Mobile','Company name']],
 ['two boxes on a line','<div>Phone <input name=cc1 size=3> <input name=nn size=9></div>',['Phone','Phone, part 2']],
 ['radio group','<div><div>Gender</div><div><label><input type=radio name=g1 value=1> Male</label> <label><input type=radio name=g1 value=2> Female</label></div></div>',['Gender']],
 ['hidden text','<span style="display:none">Trap</span><input name=district>',['District']],
 ['random code','<input name="x_9f">',['Unlabelled box 1']],
 ['secrets stay out','<div><span>Password</span><input name=a></div><div><span>Credit Card Number</span><input name=b></div><div><span>Card Verification Code</span><input name=c></div><div><span>CVC</span><input name=d></div><div><span>Aadhaar card number</span><input name=e></div>',['Aadhaar card number']],
 ['agreements stay out','<div><input type=checkbox name=t9> <span>I agree to the terms</span></div><div><input type=checkbox name=h1> <span>Hostel needed</span></div>',['Hostel needed']],
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const p=await browser.newPage();
  for(const [name,html,want] of cases){
   await p.setContent('<body><form>'+html+'</form>');await p.addScriptTag({path:'fields.js'});
   assert.deepEqual(await p.evaluate(()=>siteFields().fields.map(f=>f.label)),want,name);
  }
  // Fill by position still lands in the right box.
  await p.setContent('<div><div>Birth Place</div><div><input name="67birth_pl"></div></div><div><div>State / Province</div><div><input name="14adrstate"></div></div>');await p.addScriptTag({path:'fields.js'});
  assert.deepEqual(await p.evaluate(()=>{const s=siteFields();return [matchField('Place of birth',s.fields[0]),matchField('State',s.fields[1]),siteFields([{field:s.fields[1],value:'AP'}],s.url,s.marker).filled,document.querySelectorAll('input')[1].value];}),[2,2,[1],'AP']);
  console.log('Visible label checks passed: '+cases.length+' layouts.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exit(1);});
