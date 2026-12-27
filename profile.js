function refreshLimits(){
  const {width,height,min,max}=limits.Photo;
  if(current===0) $('requirement').textContent='JPG · '+width+'×'+height+' px · '+min+'–'+max+' KB ↗';
  if(current===1||current===2) $('requirement').textContent=profiles[current][4][0]+' · PDF under '+limits.PDF.max+' KB ↗';
}
function confirmFlatten(name){
  const doc=documents[name];
  if(!doc.pages||doc.file.size<limits.PDF.max*1000||doc.flatten) return true;
  doc.flatten=confirm('This PDF is too large. Create a smaller image-only copy? Selectable text, links, accessibility tags and digital signatures will be lost. Keep the original for official use.');
  return doc.flatten;
}
function showSizes(rule){
  $('pixels').hidden=!rule.width;
  for(const key of ['width','height','min','max']){
    $(key).disabled=!(key in rule);
    $(key).value=rule[key]??'';
  }
  $('sizeNote').textContent=!rule.width?'Only oversized PDFs need compression. All PDF slots share this limit.':selected==='Photo'?'The center of your photo is kept. Check the crop before sharing.':'Your whole signature fits on a white background.';
}
const ruleKey=()=>selected in defaults?selected:'PDF';
$('settings').onclick=()=>{showSizes(limits[ruleKey()]);$('sizes').showModal();};
$('defaultLimits').onclick=()=>showSizes(defaults[ruleKey()]);
$('sizeForm').onsubmit=e=>{
  e.preventDefault();
  const rule={};
  for(const key of Object.keys(defaults[ruleKey()])) rule[key]=$(key).valueAsNumber;
  if(rule.min>rule.max){$('sizeNote').textContent='Minimum must not exceed maximum.';return;}
  limits[ruleKey()]=rule;
  cancel();
  refreshLimits();
  $('sizes').close();
  $('spec').textContent='Target: '+(rule.width?rule.width+' × '+rule.height+' · '+rule.min+'–':'under ')+rule.max+' KB';
};
$('edit').onclick=()=>{
  if(busy) cancel();
  $('profileName').textContent=profiles[current][0];
  $('profileRows').replaceChildren();
  profiles[current][1].forEach((key,i)=>{
    const label=document.createElement('label');
    const value=document.createElement('input');
    value.autocomplete='off';
    value.maxLength=180;
    value.value=personal.has(current)?profiles[current][2][i]:'';
    if(current===3){
      const name=document.createElement('input');
      name.maxLength=30;
      name.value=document.querySelectorAll('#fields label')[i].textContent.trim()||key;
      name.required=true;
      name.setAttribute('aria-label','Field name '+(i+1));
      value.setAttribute('aria-label','Value '+(i+1));
      label.append(name);
    }else label.textContent=key;
    label.append(value);
    $('profileRows').append(label);
  });
  $('profile').showModal();
};
$('closeProfile').onclick=()=>$('profile').close();
$('details').onsubmit=e=>{
  e.preventDefault();
  Array.from($('profileRows').children).forEach((row,i)=>{
    if(current===3) profiles[current][1][i]=row.firstElementChild.value.trim();
    profiles[current][2][i]=row.lastElementChild.value.trim();
  });
  personal.set(current,true);
  $('profile').close();
  choose(current);
  caption('Your details are ready for this tab.');
};
choose(0);

$('how').onclick=()=>$('install').showModal();
