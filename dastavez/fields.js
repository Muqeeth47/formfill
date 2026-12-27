// Injected only in the tab the user invoked the extension on. No form submission.
function siteFields(changes,expectedURL){
  if(expectedURL && location.href!==expectedURL) return {stale:true};
  const elements=[...document.querySelectorAll('input,textarea,select')];
  function describe(el,i){
    if(!el || !el.isConnected || el.matches(':disabled,[readonly],[multiple]:not(input),[aria-disabled=true]') ||
       el.closest('[inert],[hidden],[aria-hidden=true]') || !el.checkVisibility({opacityProperty:true,visibilityProperty:true}) ||
       !el.offsetWidth || !el.offsetHeight ||
       !['text','email','tel','url','date','number','file','textarea','select-one'].includes(el.type) ||
       el.value || /password|one-time-code|cc-/i.test(el.autocomplete)) return;
    const label=(el.labels?.[0]?.innerText||el.getAttribute('aria-label')||el.placeholder||el.name||el.id||'').trim().slice(0,80);
    if(!label || /password|otp|passcode|verification code|credit card|cvv/i.test(label)) return;
    const help=(el.getAttribute('aria-describedby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ');
    const hint=el.type==='file'?[label,help,el.title,el.nextElementSibling?.matches('small,span')?el.nextElementSibling.textContent:''].join(' ').slice(0,500):'';
    return {i,label,type:el.type,accept:el.accept||'',key:el.name||el.id||'',hint};
  }
  if(!changes) return {url:location.href,fields:elements.map(describe).filter(Boolean)};
  const filled=[];
  for(const {field,value,file} of changes){
    const el=elements[field.i];
    const live=describe(el,field.i); if(location.href!==expectedURL || !live || Object.keys(live).some(key=>live[key]!==field[key])) continue;
    try{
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
        let text=value;
        if(el.type==='select-one'){
          const option=[...el.options].find(o=>!o.disabled&&(o.value===value||o.text.trim().toLowerCase()===value.toLowerCase()));
          if(!option) continue;
          text=option.value;
        }
        const set=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set;
        set.call(el,text);
        if(!el.value||!el.validity.valid){set.call(el,'');continue;}
      }
      for(const event of ['input','change']) el.dispatchEvent(new Event(event,{bubbles:true}));
      if(el.value) filled.push(field.i);
    }catch{ /* Keep the local download available for unsupported upload widgets. */ }
  }
  return {filled};
}
function sameLabel(source,dest){
  const normalize=text=>text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const aliases=[['currentctc','currentsalary'],['expectedctc','expectedsalary'],['fathername','fathersname'],['mothername','mothersname'],['address','streetaddress'],['gpa','cgpa'],['linkedin','linkedinurl'],['github','githuburl'],['rollnumber','rollno'],['name','fullname','legalname','applicantname'],['dateofbirth','dob','birthdate'],['photo','portrait','passportphoto'],['resume','cv','resumepdf'],['email','emailaddress'],['phone','phonenumber','mobile']];
  const a=normalize(source),b=normalize(dest);
  return Boolean(a&&b)&&(a===b||aliases.some(group=>group.includes(a)&&group.includes(b)));
}
function encodeFile(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve({name:file.name,type:file.type,data:reader.result.split(',')[1]});
    reader.onerror=reject;
    reader.readAsDataURL(file);
  });
}
