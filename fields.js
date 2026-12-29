// Injected only in the tab the user invoked the extension on. No form submission.
// Runs inside the page, so it cannot use any helper defined outside itself.
function siteFields(changes,expectedURL,expectedMarker){
  if(expectedURL && (location.href!==expectedURL||globalThis.__dastavezReview!==expectedMarker)) return {stale:true};
  const elements=[...document.querySelectorAll('input,textarea,select')];
  const tidy=text=>(text||'').replace(/\s+/g,' ').trim();
  const referenced=(el,name)=>tidy((el?.getAttribute(name)||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' '));
  const seen=el=>!!el&&el.checkVisibility({opacityProperty:true,visibilityProperty:true})&&el.offsetWidth>0&&el.offsetHeight>0;
  // A label wrapped around a dropdown must not include every option as text.
  function labelText(el){
    const label=el.labels?.[0];
    if(!label?.querySelector('select,textarea'))return tidy(label?.innerText);
    const copy=label.cloneNode(true);
    copy.querySelectorAll('select,textarea,script,style').forEach(x=>x.remove());
    return tidy(copy.textContent);
  }
  const choice=el=>el.type==='radio'||el.type==='checkbox';
  const group=el=>el.type==='radio'&&el.name?elements.filter(x=>x.type==='radio'&&x.name===el.name&&x.form===el.form):[el];
  const choiceText=el=>tidy(el.labels?.[0]?.innerText||el.getAttribute('aria-label')||referenced(el,'aria-labelledby')||(el.nextSibling?.nodeType===3?el.nextSibling.textContent:'')||el.value);
  const plain=text=>(text||'').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
  const synonyms=[['m','male'],['f','female'],['y','yes','true'],['n','no','false']];
  const same=(a,b)=>{a=plain(a);b=plain(b);return !!a&&(a===b||synonyms.some(s=>s.includes(a)&&s.includes(b)));};
  function blank(el){
    if(choice(el)) return !group(el).some(x=>x.checked);
    if(el.type==='select-one'&&el.selectedIndex<=0) return !el.value||/^[\s\-–—.*]*(?:(?:select|choose|please|pick)\b.*)?$/i.test(el.options[0]?.text||'');
    return !el.value;
  }
  function describe(el,i){
    if(!el || !el.isConnected || el.matches(':disabled,[readonly],[multiple]:not(input),[aria-disabled=true]') ||
       !['text','email','tel','url','date','number','file','textarea','select-one','radio','checkbox'].includes(el.type) ||
       !blank(el) || /password|one-time-code|cc-/i.test(el.autocomplete)) return;
    const members=group(el);
    if(el!==members[0]) return;
    // Styled uploads and choices often hide the real input behind a visible label or box.
    const styled=el.type==='file'||choice(el);
    const shown=seen(el)||(styled&&members.some(x=>seen(x)||[...x.labels||[]].some(seen)))||(el.type==='file'&&el.parentElement!==document.body&&seen(el.parentElement));
    if(!shown||(styled?el.parentElement:el)?.closest('[inert],[hidden],[aria-hidden=true]')) return;
    const auto=(el.autocomplete||'').split(' ').pop();
    const own=referenced(el,'aria-labelledby')||labelText(el)||tidy(el.getAttribute('aria-label'))||tidy(el.placeholder);
    let label=own||el.name||el.id||auto||'';
    if(el.type==='radio'){
      const set=el.closest('[role=radiogroup]'),box=el.closest('fieldset');
      const alone=box&&[...box.querySelectorAll('input[type=radio]')].every(x=>members.includes(x));
      label=referenced(set,'aria-labelledby')||tidy(set?.getAttribute('aria-label'))||(alone&&tidy(box.querySelector('legend')?.innerText))||el.name||own;
    }
    if(el.type==='file'&&/^\W*(?:choose|upload|browse|select|attach|drag|drop|add)\b(?:\W|a|an|the|your|file|files|document|here|or|and|to|drop|browse|upload|click)*$/i.test(label)) label=el.name||el.id||label;
    label=tidy(label).slice(0,80);
    if(!label || /password|otp|passcode|verification code|credit card|cvv|one.time.code|security code/i.test([label,el.name,el.id].join(' '))) return;
    // Agreements are always the person's own decision.
    if(choice(el)&&/\b(?:agree|terms|conditions|consent|declar\w*|certify|accept|privacy|policy|subscribe|newsletter|undertak\w*|hereby|confirm)\b/i.test([label,own,el.name.replace(/[_-]/g,' ')].join(' '))) return;
    const help=referenced(el,'aria-describedby');
    const near=el.nextElementSibling?.matches('small,span')?el.nextElementSibling.textContent:'';
    const around=el.type==='file'&&!seen(el)?tidy(el.parentElement.innerText):'';
    const hint=el.type==='file'?[label,help,el.title,near,around.length<300?around:''].join(' ').slice(0,500):'';
    const part='(dd?|mm?m?|yyyy|yy)';
    const format=['text','tel'].includes(el.type)?[el.placeholder,own,help,el.title,near].join(' | ').match(new RegExp('\\b'+part+'([/. -])'+part+'\\2'+part+'\\b|\\bddmmyyyy\\b','i'))?.[0].toUpperCase()||'':'';
    const options=el.type==='radio'?members.map(choiceText).join(' / ').slice(0,200):'';
    const texts=el.type==='radio'?members.map(choiceText):el.type==='checkbox'?['Yes']:el.type==='select-one'?[...el.options].filter((o,n)=>!o.disabled&&o.value&&!(n===0&&el.selectedIndex<=0)).map(o=>tidy(o.text)):[];
    const choices=texts.length<=300?texts.filter(Boolean).join('\n'):'';
    return {i,label,auto,type:el.type,accept:el.accept||'',key:el.name||el.id||'',hint,format,options,choices};
  }
  if(!changes){
    const marker=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    globalThis.__dastavezReview=marker;
    return {url:location.href,origin:self.origin,marker,focus:elements.indexOf(document.activeElement),fields:elements.map(describe).filter(Boolean)};
  }
  const filled=[];
  for(const {field,value,file} of changes){
    const el=elements[field.i];
    const live=describe(el,field.i); if(location.href!==expectedURL || !live || Object.keys(live).some(key=>key!=='choices'&&live[key]!==field[key])) continue;
    try{
      if(choice(el)){
        if(!value) continue;
        const pick=el.type==='checkbox'?(same(value,'yes')?el:null):group(el).find(x=>!x.disabled&&(same(value,choiceText(x))||same(value,x.value)));
        if(!pick) continue;
        pick.click();
        if(pick.checked) filled.push(field.i);
        continue;
      }
      if(file){
        if(el.type!=='file') continue;
        const allowed=el.accept.toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
        if(allowed.length&&!allowed.some(a=>a===file.type||a===file.type.split('/')[0]+'/*'||(a.startsWith('.')&&file.name.toLowerCase().endsWith(a)))) continue;
        const transfer=new DataTransfer();
        transfer.items.add(new File([Uint8Array.from(atob(file.data),c=>c.charCodeAt(0))],file.name,{type:file.type}));
        el.files=transfer.files;
        if(!el.files.length) continue;
      }else{
        if(el.type==='file'||!value||el.maxLength>=0&&value.length>el.maxLength) continue;
        const before=el.value;
        let text=value;
        if(el.type==='select-one'){
          const open=[...el.options].filter(o=>!o.disabled);
          const option=open.find(o=>o.value===value||o.text.trim().toLowerCase()===value.toLowerCase())||open.find(o=>same(o.text,value)||same(o.value,value));
          if(!option) continue;
          text=option.value;
        }
        const set=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set;
        set.call(el,text);
        if(!el.value||!el.validity.valid){set.call(el,before);continue;}
      }
      for(const event of ['input','change']) el.dispatchEvent(new Event(event,{bubbles:true}));
      if(el.isConnected&&el.value) filled.push(field.i);
    }catch{ /* Keep the local download available for unsupported upload widgets. */ }
  }
  return {filled};
}
// Reduces "Enter your Mobile No.*" and "mobile_number" to the same key.
function labelKey(text){
  const filler=new Set('enter your please the a an my confirm provide upload attach choose number no num required optional mandatory here'.split(' '));
  const words={fathers:'father',mothers:'mother',guardians:'guardian',parents:'parent',spouses:'spouse',aadhar:'aadhaar',adhar:'aadhaar',adhaar:'aadhaar',license:'licence',photograph:'photo',telephone:'phone'};
  let t=(text||'').replace(/^\w+\[(\w+)\]$/,'$1').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([A-Z])([A-Z][a-z])/g,'$1 $2').toLowerCase()
    .replace(/['’]s\b/g,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ')
    .replace(/\bas (?:per|in|on|mentioned|given|shown)\b.*$/,'').replace(/\bin (?:days|months|years)\b/,'').replace(/\b\d+ digits?\b/,'')
    .replace(/\b(?:dd?|mm?m?|yyyy|yy) (?:dd?|mm?m?|yyyy|yy) (?:dd?|mm?m?|yyyy|yy)\b|\bddmmyyyy\b/,'')
    .replace(/\b(?:(?:class|std|standard) )?(?:10th|tenth|ssc|sslc)\b(?: (?:class|std|standard))?/,'class 10')
    .replace(/\b(?:(?:class|std|standard) )?(?:12th|twelfth|hsc)\b(?: (?:class|std|standard))?/,'class 12').trim()
    .replace(/^(.+?) of (.+)$/,'$2 $1');
  t=t.split(' ').filter(w=>!filler.has(w)).map(w=>words[w]||w).join(' ')
    .replace(/^(?:applicant|candidate|student) (?=(?:full |first |last |middle )?name\b|email|mobile|phone|address|gender|birth|dob|photo|signature)/,'')
    .replace(/\b(pan|aadhaar|voter id) card\b/,'$1').replace(/ /g,'');
  return t.replace(/^(.{3,}?)(?:number|no)$/,'$1');
}
const labelAliases=new Map(`firstname givenname forename
lastname familyname surname
middlename additionalname
pincode postcode zipcode zip postalcode areapincode
addressline1 street1
addressline2 street2
city addresslevel2 town
state province addresslevel1
country countryname
institution college collegename institutionname
currentemployer company organization currentcompany companyname
currentrole jobtitle organizationtitle currentdesignation
passport
portfolio portfoliourl portfoliowebsite
website personalwebsite websiteurl
covernote coverletter
currentctc currentsalary currentcompensation
expectedctc expectedsalary expectedcompensation
fathername father fathersname fatherfullname
mothername mother mothersname motherfullname
address streetaddress fulladdress
gpa cgpa
percentage aggregatepercentage overallpercentage markspercentage percentagemarks
totalexperience experience workexperience experienceyears totalexperienceyears
linkedin linkedinurl linkedinprofile linkedinprofileurl
github githuburl githubprofile
name fullname legalname
gender sex
birthdate dob bday dateofbirth
photo portrait passportphoto passportsizephoto recentphoto
resume cv resumepdf resumecv cvresume
transcript marksheet
id idproof identityproof photoid idcard identitycard
email emailaddress emailid contactemail
phone mobile mobilephone cellphone tel telnational contact contactphone contactmobile`.split('\n').flatMap((line,i)=>line.split(' ').map(word=>[word,i])));
function sameLabel(source,dest){
  const a=labelKey(source),b=labelKey(dest);
  return Boolean(a&&b)&&(a===b||(labelAliases.has(a)&&labelAliases.get(a)===labelAliases.get(b)));
}
// 2: the visible label agrees. 1: only the page's internal name does. 0: no match.
function matchField(name,field){
  const clean=field.label.replace(/\d+\s*(?:px|x|×|kb|mb).*$/i,'').replace(/\s*[(\[].*$/,'').trim();
  if(sameLabel(name,clean))return 2;
  // "Father's mobile" named "mobile" must not receive the applicant's own number.
  if(/father|mother|guardian|parent|spouse|husband|wife|emergency|alternat|secondary|referee|reference|referr|permanent|previous|manager|advisor/i.test(clean))return 0;
  return sameLabel(name,field.key)||sameLabel(name,field.auto)?1:0;
}
// Reads a typed date in the page's order, day first by default. Returns '' when unsure.
function dateToISO(text,format=''){
  const compact=/^(\d{2})(\d{2})(\d{4})$/.exec(text.trim());
  const parts=compact?compact.slice(1):text.trim().split(/[\s/.-]+/);
  if(parts.length!==3)return '';
  const [year,month,day]=parts[0].length===4?parts:/^M/i.test(format)?[parts[2],parts[0],parts[1]]:[parts[2],parts[1],parts[0]];
  const named=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(month.slice(0,3).toLowerCase())+1;
  const iso=[year,String(named||month).padStart(2,'0'),day.padStart(2,'0')].join('-');
  const date=new Date(iso+'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(iso)&&!isNaN(date)&&date.toISOString().startsWith(iso)?iso:'';
}
// Saved dates use YYYY-MM-DD. Text boxes get the format the page asks for, or day first.
function fitValue(value,field){
  // Dates kept as typed by older vaults are day first. Reorder them when the page names a format.
  if(field.format&&/^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}$/.test(value))value=dateToISO(value)||value;
  const iso=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value),local=/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  if(field.type==='date')return local&&local[2]<=12?[local[3],local[2].padStart(2,'0'),local[1].padStart(2,'0')].join('-'):value;
  if(!iso||!['text','tel'].includes(field.type))return value;
  const [,year,month,day]=iso;
  const names=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return (field.format||'DD/MM/YYYY').replace(/Y+|M+|D+/g,part=>({YYYY:year,YY:year.slice(2),MMM:names[month-1],MM:month,M:String(+month),DD:day,D:String(+day)})[part]);
}
function encodeFile(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve({name:file.name,type:file.type,data:reader.result.split(',')[1]});
    reader.onerror=reject;
    reader.readAsDataURL(file);
  });
}
