'use strict';
const identity=['First name','Middle name','Last name','Preferred name','Title','Date of birth','Gender','Nationality','Place of birth','Country of birth','Marital status','Languages spoken'];
const contact=['Email','Alternate email','Phone','Country calling code','Alternate phone','WhatsApp number','Emergency contact name','Emergency contact phone','Emergency contact relationship'];
const address=['Address','Address line 1','Address line 2','House number','Street','Locality','Landmark','Village','Mandal','City','District','State','PIN code','Country','Permanent address','Permanent city','Permanent state','Permanent PIN code','Permanent country'];
const education=['Institution','University','Board','Degree','Course','Department','Specialization','Roll number','Registration number','Student ID','GPA','GPA scale','Percentage','Start year','Graduation year','Semester','Year of study','Education level','Mode of study'];
const family=['Father name','Mother name','Guardian name','Guardian relationship','Spouse name','Parent phone','Parent email','Father occupation','Mother occupation','Annual family income'];
const common={'Contact':contact,'Address':address};
const catalog=[
  {'Personal':['Legal name',...identity,'Occupation','Citizenship','Domicile state'],...common,'Family':family,
    'Identification':['ID type','ID number','Aadhaar number','PAN number','Voter ID','Driving licence number','ID issue date','ID expiry date','Issuing authority'],
    'Passport & visa':['Passport number','Passport issue date','Passport expiry date','Passport issuing country','Passport issue place','Visa type','Visa number','Visa expiry date','Destination country','Purpose of visit','Arrival date','Departure date']},
  {'Personal':['Full name',...identity],...common,
    'Work':['Current employer','Current role','Department','Industry','Employment type','Work location','Total experience','Relevant experience','Work start date','Last working day','Notice period','Available from','Current CTC','Expected CTC','Currency','Current salary period','Reason for leaving','Manager name'],
    'Job preferences':['Position applied for','Job ID','Preferred location','Work mode','Willing to relocate','Work authorization','Visa sponsorship','Referral name','Referral email','How did you hear about us','Interview availability'],
    'Links & skills':['LinkedIn','GitHub','Portfolio','Website','Personal blog','Behance','Dribbble','Kaggle','LeetCode','Primary skills','Other skills','Certifications','Professional summary','Cover note','Achievements'],
    'Education':education,'References':['Reference name','Reference title','Reference company','Reference email','Reference phone','Reference relationship']},
  {'Personal':['Full name',...identity],...common,'Education':education,
    'Previous study':['Class 10 school','Class 10 board','Class 10 percentage','Class 10 passing year','Class 12 college','Class 12 board','Class 12 percentage','Class 12 passing year','Previous institution','Previous qualification','Entrance exam','Exam score','Rank','Hall ticket number'],
    'Family':family,'Scholarship':['Scholarship name','Application number','Academic year','Annual tuition fees','Hostel fees','Existing scholarship','Research interests','Statement of purpose','Extracurricular activities','Awards','Advisor name','Advisor email']},
  {'Personal':['Full name',...identity],...common}
];
// Everything: a combined view of all profiles. It stores nothing of its own.
const MASTER=4;
catalog.push(catalog.reduce((all,group)=>{
  for(const [title,names] of Object.entries(group))all[title]=[...new Set([...all[title]||[],...names.filter(name=>name!=='Legal name')])];
  return all;
},{}));
// One value for every profile. A profile can still keep its own under the same name.
const sharedNames=new Set(['Full name',...identity,...contact,...address]);
const addressNames=new Set(address);
const profileNames=['Government','Job','Academic','Custom','Everything'];
const canonical=name=>name==='Legal name'?'Full name':name;
const shownName=(name,index)=>index===0&&name==='Full name'?'Legal name':name;
const datePreset=name=>/date|available from|last working day/i.test(name)&&catalog.some(group=>Object.values(group).flat().includes(name));
// Vaults saved before shared basics. A value moves only when no profile disagrees.
function upgradeVault(vault){
  if(vault.shared)return vault;
  vault.shared=[];
  for(const name of sharedNames){
    const found=vault.profiles.flatMap(rows=>rows.filter(([key,value])=>canonical(key)===name&&value.trim()).map(row=>row[1]));
    if(!found.length||new Set(found.map(value=>value.trim())).size>1)continue;
    vault.shared.push([name,found[0]]);
    vault.profiles=vault.profiles.map(rows=>rows.filter(([key])=>canonical(key)!==name));
  }
  return vault;
}
// Every saved answer by name, with the profiles that hold each different value.
function savedValues(vault){
  const all=new Map();
  vault.profiles.forEach((rows,index)=>rows.forEach(([key,value])=>{
    if(!value.trim())return;
    const name=canonical(key),values=all.get(name)||new Map();
    values.set(value.trim(),[...values.get(value.trim())||[],index]);all.set(name,values);
  }));
  return all;
}
const holders=list=>list.map(index=>profileNames[index]).join(' and ');
function masterAnswers(vault){
  const all=savedValues(vault),result=[];
  for(const [name,value] of vault.shared){
    if(!value.trim())continue;
    const others=[...all.get(name)||[]].filter(([other])=>other!==value.trim());
    all.delete(name);
    // The answer for all profiles leads. A profile's exception stays available.
    result.push({name,value,own:others.length>0});
    for(const [other,list] of others)result.push({name,value:other,own:false,from:holders(list)});
  }
  for(const [name,values] of all)for(const [value,list] of values)
    result.push({name,value,own:false,...(values.size>1?{from:holders(list)}:{})});
  return result.map(answer=>answer.from?{...answer,id:'text:'+answer.name+'@'+answer.from}:answer);
}
// What the editor may change. Answers that differ between profiles are left out.
function ownRows(vault,index){
  if(index!==MASTER)return vault.profiles[index];
  return [...savedValues(vault)].filter(([name,values])=>!sharedNames.has(name)&&values.size===1).map(([name,values])=>[name,[...values.keys()][0]]);
}
function setOwnRows(vault,index,rows,before){
  if(index!==MASTER){vault.profiles[index]=mergeEdits(vault.profiles[index],rows,before);return;}
  const base=new Map(before),mine=new Map(rows);
  for(const name of new Set([...base.keys(),...mine.keys()])){
    if(base.get(name)===mine.get(name))continue;
    if(mine.has(name))setAnswer(vault,MASTER,name,mine.get(name));
    else vault.profiles=vault.profiles.map(list=>list.filter(([key])=>canonical(key)!==name));
  }
}
function answersFor(vault,index){
  if(index===MASTER)return masterAnswers(vault);
  const own=vault.profiles[index].filter(([,value])=>value.trim());
  const taken=new Set(own.map(([name])=>canonical(name)));
  return [...vault.shared.filter(([name,value])=>value.trim()&&!taken.has(name)).map(([name,value])=>({name:shownName(name,index),value,own:false})),
    ...own.map(([name,value])=>({name,value,own:true}))];
}
const isShared=(vault,index,name)=>sharedNames.has(canonical(name))&&index===MASTER||sharedNames.has(canonical(name))&&!vault.profiles[index].some(([key,value])=>canonical(key)===canonical(name)&&value.trim());
function setAnswer(vault,index,name,value){
  if(index===MASTER&&!sharedNames.has(canonical(name))){
    // Update it wherever it is used, or add it to each profile that has the field.
    const used=[0,1,2,3].filter(i=>vault.profiles[i].some(([key,old])=>key===name&&old.trim()));
    const listed=[0,1,2].filter(i=>Object.values(catalog[i]).flat().includes(name));
    for(const i of used.length?used:listed.length?listed:[3])setAnswer(vault,i,name,value);
    return;
  }
  const shared=isShared(vault,index,name),rows=shared?vault.shared:vault.profiles[index],key=shared?canonical(name):name;
  const row=rows.find(([existing])=>existing===key);
  if(row)row[1]=value;else rows.push([key,value]);
}
// Where a typed answer would be kept: a saved name, a known name, or the page's own label.
function answerName(field,vault,index){
  const names=[...new Set([...answersFor(vault,index).map(a=>a.name),...Object.values(catalog[index]).flat()])];
  for(const level of [2,1]){const name=names.find(n=>matchField(n,field)===level);if(name)return name;}
  return field.label.replace(/\s*[(\[].*$/,'').replace(/[\s*:]+$/,'').trim().slice(0,60)||field.key||'Answer';
}
const webMode=['http:','https:','file:'].includes(location.protocol);
const api=globalThis.browser||globalThis.chrome;
// Splits the editor into this profile's own answers and the shared ones.
function editorRows(draft=false){
  const own=[],shared=[];
  for(const row of $('rows').querySelectorAll('.entry')){
    const name=row.querySelector('.fieldName').value.trim(),value=row.querySelector('.answer').value.trim();
    const common=row.dataset.scope==='shared',mine=row.dataset.scope==='own';
    if(row.dataset.scope==='fixed')continue;
    if(common){if(value)shared.push([canonical(name),value]);continue;}
    if(mine&&row.sharedValue)shared.push([canonical(name),row.sharedValue]);
    if(value||(draft&&(mine||(!row.dataset.scope&&row.closest('#extras')&&name))))own.push([name,value]);
  }
  return {own,shared};
}
function renderEditor(rows){
  const root=$('rows'),index=data.active;
  const own=new Map(rows.own),shared=new Map(rows.shared),master=index===MASTER,saved=master?savedValues(data):new Map();
  $('search').value='';$('filled').checked=false;
  for(const [title,names] of Object.entries(catalog[index])){
    const section=node('details');
    section.open=title==='Personal'&&index!==3;
    section.append(node('summary',title));
    for(const name of names){
      const key=canonical(name),common=sharedNames.has(key),mine=own.has(name);
      addRow(name,(mine?own.get(name):common?shared.get(key):'')||'',section,true,common?(mine?'own':'shared'):'',shared.get(key)||'');
      own.delete(name);
      const row=section.lastElementChild,values=saved.get(key);
      if(!values)continue;
      const other=[...values].filter(([value])=>value!==(shared.get(key)||'').trim());
      if(common&&other.length)row.append(node('small',other.map(([value,list])=>holders(list)+': '+value).join(' · ')));
      if(!common&&values.size>1)fixRow(row,values);
    }
    root.append(section);
  }
  const section=node('details');
  section.id='extras';section.open=true;
  section.append(node('summary','Your own fields'));
  root[index===3?'prepend':'append'](section);
  for(const [name,value] of own)addRow(name,value,section);
  const known=new Set(Object.values(catalog[index]).flat());
  for(const [name,values] of saved)if(values.size>1&&!known.has(name)&&!sharedNames.has(name)){addRow(name,'',section);fixRow(section.lastElementChild,values);}
  if(index===3&&!own.size)addRow('','',section);
  filterRows();
}
// Profiles disagree here, so changing it in one place could lose an answer.
function fixRow(row,values){
  row.dataset.scope='fixed';
  const input=row.querySelector('.answer');
  input.type='text';input.readOnly=true;input.value=[...values.keys()].join(' / ');
  row.querySelector('.fieldName').readOnly=true;row.querySelector('button')?.remove();
  row.append(node('small','Different in '+holders([...values.values()].flat())+'. Choose that profile to change it.'));
}
function filterRows(){
  const query=$('search').value.trim().toLowerCase();
  let count=0;
  for(const group of $('rows').children){
    let visible=0,filled=0;
    for(const row of group.querySelectorAll('.entry')){
      const key=row.querySelector('.fieldName').value;
      const has=!!row.querySelector('.answer').value.trim();
      if(has)filled++;
      row.hidden=!key.toLowerCase().includes(query)||($('filled').checked&&!has);
      if(!row.hidden)visible++;
    }
    group.hidden=!visible;
    if(query||$('filled').checked)group.open=true;
    group.querySelector('summary').dataset.count=filled||'';
    count+=visible;
  }
  $('empty').hidden=!!count;
}
function addRow(name='',value='',parent=$('extras'),preset=false,scope='',sharedValue=''){
  const row=node('div');row.className='entry';
  const key=node('input');
  key.className='fieldName';key.placeholder='Field name';key.value=name;
  key.setAttribute('aria-label','Field name');
  const multiline=/summary|cover note|statement of purpose|address$|achievements/i.test(name);
  const input=node(multiline?'textarea':'input');input.className='answer';
  input.placeholder='Your answer';input.value=value;
  input.setAttribute('aria-label',name||'Your answer');
  if(preset){
    key.type='hidden';
    const label=node('label',name); label.append(input);
    row.append(key,label);
    // Older vaults hold dates as typed. A date box would show them blank and lose them.
    if(datePreset(name)&&(!value||/^\d{4}-\d{2}-\d{2}$/.test(value)))input.type='date';
    if(scope)addScope(row,input,scope,sharedValue);
  }else{
    row.append(key,input,button('Remove',()=>{row.remove();edited();filterRows();}));
    key.oninput=()=>{edited();input.setAttribute('aria-label',key.value||'Your answer');};
  }
  input.addEventListener('input',edited);
  for(const item of [key,input])item.autocomplete='off';
  parent.append(row);
  return key;
}
function addScope(row,input,scope,sharedValue){
  const toggle=button('',()=>{
    const own=row.dataset.scope==='shared';
    row.dataset.scope=own?'own':'shared';
    if(own)row.sharedValue=new Map(editorBase.shared).get(canonical(row.querySelector('.fieldName').value))||'';
    else if(row.sharedValue)input.value=row.sharedValue;
    paint();edited();
  });
  toggle.className='scope';
  if(data.active===MASTER){row.dataset.scope='shared';return;}
  function paint(){
    const own=row.dataset.scope==='own';
    toggle.textContent=own?'Only in '+profileNames[data.active]:'All profiles';
    toggle.title=own?'Click to use the shared answer':'Click to keep a separate answer for '+profileNames[data.active];
    toggle.hidden=!own&&!input.value.trim();
  }
  row.dataset.scope=scope;row.sharedValue=sharedValue;
  input.addEventListener('input',paint);
  row.append(toggle);paint();
}
$('search').oninput=filterRows;$('filled').onchange=filterRows;
$('add').onclick=()=>{
  $('search').value='';$('filled').checked=false;
  const key=addRow();
  $('extras').open=true;filterRows();key.focus();
};
$('detailsForm').onsubmit=safe(async()=>{
  const {own,shared}=editorRows();
  const names=Array.from($('rows').querySelectorAll('.entry')).filter(row=>row.querySelector('.answer').value.trim()).map(row=>row.querySelector('.fieldName').value.trim());
  if(names.some(k=>!k)||new Set(names.map(k=>k.toLowerCase())).size!==names.length)throw Error('Give each saved answer a unique field name.');
  if(!await commitGuarded(v=>{
    setOwnRows(v,v.active,own,editorBase.own);
    v.shared=mergeEdits(v.shared,shared,editorBase.shared);
  },own.some(([name])=>sensitiveName.test(name))))return;
  dropDraft();show(0);note('Saved '+names.length+' answers on this device.');
});
