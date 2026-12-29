'use strict';
const $=id=>document.getElementById(id);
const sections=['fillPage','editor','cabinet','security'];
const tabs=[...document.querySelectorAll('nav button')];
let data,panel=0,replaceId,scanVersion=0,dirty=false,locked=false,pick=null;
// A detached page keeps working on the tab it was opened from.
const query=new URLSearchParams(location.search);
const sourceId=/^\d+$/.test(query.get('tab')||'')?Number(query.get('tab')):null;
let filling=false,inWindow=false;
const urls=[];
function node(tag,text){
  const item=document.createElement(tag);
  if(text!==undefined)item.textContent=text;
  return item;
}
function note(text,error=false){
  $('status').textContent=text; $('status').classList.toggle('error',error);
}
function safe(fn){
  return async e=>{
    e?.preventDefault();
    try{await fn(e);}
    catch(err){note(err.message||'Could not complete this action.',true);}
  };
}
function button(text,fn){
  const b=node('button',text);
  b.type='button'; b.onclick=safe(fn);return b;
}
function download(file){
  const link=node('a','Download '+file.name);
  link.href=URL.createObjectURL(file);urls.push(link.href);
  link.download=file.name;
  return link;
}
function fromDoc(doc){
  return new File([Vault.binary(doc.data)],doc.name,{type:doc.type});
}
function clearView(){
  scanVersion++;
  urls.splice(0).forEach(url=>URL.revokeObjectURL(url));
  for(const id of ['records','copies','reviewList','rows']) $(id).replaceChildren();
  if($('search')) $('search').value='';
  for(const id of ['secret','repeat','phrase','backup','file']) $(id).value='';
  $('apply').disabled=true;$('apply').onclick=null;
}
async function commit(change){
  for(let attempt=0;;attempt++){
    const next=structuredClone(data);
    change(next);
    try{await Vault.save(next);data=next;break;}
    catch(err){if(!err.stale||attempt||!await refresh())throw err;}
  }
  announce('saved');
  // Asks the browser not to clear the web vault when space runs low.
  if(webMode)navigator.storage?.persist?.().catch(()=>{});
}
// Several forms can be open at once, each with its own view of the same vault.
const views=new BroadcastChannel('dastavez');
const announce=type=>views.postMessage(type);
async function refresh(){
  let fresh=await Vault.reload().catch(()=>null);
  if(!fresh&&memory()){
    const {unlocked}=await memory().get('unlocked');
    if(unlocked?.until>Date.now())fresh=await Vault.resume(unlocked.key).catch(()=>null);
  }
  if(!fresh)return false;
  // Each view keeps its own person and profile.
  const {who,active}=data;
  // Removed in another window: start again, so their edits never land on someone else.
  if(who!=='me'&&![fresh.who,...(fresh.people||[]).map(p=>p.id)].includes(who)){dropDraft();locked=true;location.reload();return false;}
  data=Vault.focus(fresh,who);data.active=active;
  return true;
}
views.onmessage=safe(async({data:type})=>{
  if(!data||locked)return;
  if(type==='lock'){if(Vault.encrypted())await lockView();return;}
  if(!await refresh()){locked=true;location.reload();return;}
  if(dirty||filling||$('guard').open||$('cropper').open||$('personBox').open||panel===3)return;
  if(panel===0&&touched()){note('Your vault changed in another tab. Scan again to use the latest.');return;}
  show(panel);
});
async function lockView(){locked=true;await draftJob;clearView();location.reload();}
const touched=()=>!!$('reviewList').querySelector('[data-changed]')||!!$('copies').childNodes.length;
// Browser session memory: cleared when the browser closes, unavailable to websites.
const memory=()=>webMode?null:api.storage?.session;
const keepMinutes=()=>[0,5,15,60].includes(data.keep)?data.keep:15;
async function remember(){
  if(!memory())return;
  if(Vault.encrypted()&&keepMinutes()){
    await memory().set({unlocked:{key:await Vault.rawKey(),until:Date.now()+keepMinutes()*60000}});
    await api.alarms.create('lock',{delayInMinutes:keepMinutes()});
  }else await memory().remove('unlocked');
}
async function openVault(){
  const value=await Vault.init();
  if(value||!memory())return value;
  const {unlocked}=await memory().get('unlocked');
  if(!unlocked)return null;
  try{if(unlocked.until>Date.now())return await Vault.resume(unlocked.key);}catch{ /* Ask for the passphrase instead. */ }
  await memory().remove('unlocked');
  return null;
}
let draftJob=Promise.resolve(),editorBase={own:[],shared:[]};
const draftSlot=sourceId===null?'draft':'draft:'+sourceId;
function edited(){
  dirty=true;
  if(!memory())return;
  const draft={who:data.who,active:data.active,base:editorBase,...editorRows(true)};
  draftJob=draftJob.then(async()=>{if(dirty)await memory().set({[draftSlot]:await Vault.sealDraft(draft)});}).catch(()=>{});
}
// Applies only what was edited here, so another view's new answers survive.
function mergeEdits(latest,rows,before){
  const base=new Map(before),mine=new Map(rows),result=new Map(latest);
  for(const name of new Set([...base.keys(),...mine.keys()])){
    if(base.get(name)===mine.get(name))continue;
    if(mine.has(name))result.set(name,mine.get(name));else result.delete(name);
  }
  return [...result];
}
function dropDraft(){
  dirty=false;
  if(memory())draftJob=draftJob.then(()=>memory().remove(draftSlot)).catch(()=>{});
}
addEventListener('beforeunload',e=>{if(webMode&&dirty)e.preventDefault();});
const sensitiveName=/a+dha+r|\bpan\b|passport|voter|licen[cs]e|\bid number|visa number|bank|account n|ifsc|\bupi\b/i;
const sensitiveKinds=['ID','Address proof'];
function askProtect(){
  return new Promise(resolve=>{
    let answer=null;
    const box=$('guard');
    const finish=value=>{answer=value;box.close();};
    $('guardSecret').value=$('guardRepeat').value=$('guardError').textContent='';
    $('guardForm').onsubmit=e=>{
      e.preventDefault();
      const pass=$('guardSecret').value;
      $('guardError').textContent=pass.length<12?'Use at least 12 characters.':pass!==$('guardRepeat').value?'Passphrases do not match.':'';
      if(!$('guardError').textContent)finish({pass});
    };
    $('guardSkip').onclick=()=>finish({});
    $('guardCancel').onclick=()=>finish(null);
    box.onclose=()=>{$('guardSecret').value=$('guardRepeat').value='';resolve(answer);};
    box.showModal();
  });
}
// Saves a change, offering encryption the first time it holds identity details.
async function commitGuarded(change,sensitive){
  if(!sensitive||Vault.encrypted()||data.plainOk){await commit(change);return true;}
  const answer=await askProtect();
  if(!answer){note('Not saved. Your entries are still here.');return false;}
  if(!answer.pass){await commit(v=>{change(v);v.plainOk=true;});return true;}
  const next=structuredClone(data);
  change(next);
  await Vault.protect(next,answer.pass,false);
  data=next;await remember();announce('saved');
  return true;
}
function show(index,draft){
  if(dirty){
    if(!confirm('Discard unsaved details?')) return false;
    dropDraft();
  }
  clearView();
  panel=index;
  tabs.forEach((tab,i)=>{
    tab.setAttribute('aria-pressed',String(i===index));
    $(sections[i]).hidden=i!==index;
    $(sections[i]).scrollTop=0;
  });
  $('kind').hidden=index>=2;
  showPeople();
  $('kind').value=String(data.active);
  $('lock').hidden=!Vault.encrypted();
  note(Vault.encrypted()?(memory()&&keepMinutes()?'Encrypted. Stays unlocked for '+keepMinutes()+' minutes.':'Locked when you close this view.'):'Saved only in this browser. Encryption is off.');
  if(index===0) safe(scan)();
  if(index===1){editorBase=draft?.base||structuredClone({own:ownRows(data,data.active),shared:data.shared});renderEditor(draft||editorBase);}
  if(index===2) listFiles();
  if(index===3){
    $('state').textContent=Vault.encrypted()?'Your vault is encrypted.':'Your vault is stored locally without encryption.';
    $('keepRow').hidden=!Vault.encrypted()||!memory();$('keep').value=String(keepMinutes());
    $('protect').textContent=Vault.encrypted()?'Change passphrase':'Encrypt vault';
  }
  return true;
}
async function ready(value){
  data=value;
  $('unlock').hidden=!!value;$('desk').hidden=!value;$('detach').hidden=webMode||(sourceId!==null&&!inWindow);
  if(!value){note('Enter your passphrase to continue.');$('phrase').focus();return;}
  let draft;
  if(memory()){
    await remember();
    const saved=await memory().get([draftSlot,'pick']);
    await memory().remove('pick');
    api.action.setBadgeText({text:''});
    if(saved.pick&&Date.now()-saved.pick.at<120000)pick=saved.pick;

    if(saved[draftSlot])try{draft=await Vault.openDraft(saved[draftSlot]);}catch{ /* From an older vault. */ }
  }
  if(draft?.active!==data.active||(draft.who||'me')!==data.who||pick){show(sourceId!==null&&sections[query.get('panel')]?Number(query.get('panel')):0);return;}
  show(1,draft);
  dirty=true;note('Your unsaved changes are back. Save them when ready.');
}
tabs.forEach((t,i)=>t.onclick=()=>show(i));
$('kind').onchange=safe(async()=>{
  const index=Number($('kind').value);
  $('kind').value=String(data.active);
  if(dirty&&!confirm('Discard unsaved details?'))return;
  if(dirty)dropDraft();
  await commit(v=>v.active=index);show(panel);
});
// People: separate answers and files for each member of the family.
const personName=(v,id=v.who)=>id==='me'?v.myName||'Me':v.people.find(p=>p.id===id).name;
function showPeople(){
  const menu=$('person');
  menu.replaceChildren(...['me',...(data.people||[]).map(p=>p.id)].map(id=>new Option(personName(data,id),id)));
  const add=new Option('+ Add a person','+'),change=new Option((data.who==='me'?'Rename ':'Rename or remove ')+personName(data),'~');
  add.className='tool';change.className='tool';
  menu.append(add,change);menu.value=data.who;
}
function leaveEdits(){
  if(dirty&&!confirm('Discard unsaved details?'))return false;
  if(dirty)dropDraft();
  return true;
}
$('person').onchange=safe(async()=>{
  const id=$('person').value;
  $('person').value=data.who;
  if(id==='+'||id==='~'){askPerson(id==='~');return;}
  if(!leaveEdits())return;
  await commit(v=>Vault.focus(v,id));show(panel);
});
function askPerson(edit){
  $('personTitle').textContent=edit?'Change '+personName(data):'Who is this for?';
  $('personName').value=edit?personName(data):'';
  $('personError').textContent='';
  const address=answersFor(data,data.active).some(a=>addressNames.has(a.name));
  $('personSame').hidden=edit||!address;$('personCopy').checked=false;
  $('personSame').lastElementChild.textContent='Same address as '+personName(data);
  $('personRemove').hidden=!edit||data.who==='me';
  $('personSave').textContent=edit?'Save name':'Add person';
  $('personBox').dataset.edit=edit?'yes':'';
  $('personBox').showModal();$('personName').focus();
}
$('personForm').onsubmit=safe(async()=>{
  const name=$('personName').value.replace(/\s+/g,' ').trim(),edit=!!$('personBox').dataset.edit;
  const taken=['me',...(data.people||[]).map(p=>p.id)].some(id=>(!edit||id!==data.who)&&personName(data,id).toLowerCase()===name.toLowerCase());
  $('personError').textContent=!name?'Type a name first.':taken?'You already have '+name+'.':'';
  if($('personError').textContent)return;
  if(edit){
    await commit(v=>{if(v.who==='me')v.myName=name;else v.people.find(p=>p.id===v.who).name=name;});
    $('personBox').close();showPeople();note('Name saved.');return;
  }
  if(!leaveEdits())return;
  const id=crypto.randomUUID(),copy=$('personCopy').checked;
  await commit(v=>{
    const shared=copy?structuredClone(v.shared.filter(([key])=>addressNames.has(key))):[];
    v.people=[...v.people||[],{id,name,profiles:[[],[],[],[]],shared,docs:[],matches:{},active:4}];
    Vault.focus(v,id);
  });
  $('personBox').close();show(1);note('Added '+name+'. Fill in their details, then save.');
});
$('personCancel').onclick=()=>$('personBox').close();
$('personRemove').onclick=safe(async()=>{
  const id=data.who,name=personName(data),answers=answersFor(data,4).length,files=data.docs.length;
  if(!confirm('Remove '+name+' with '+answers+' saved answer'+(answers===1?'':'s')+' and '+files+' file'+(files===1?'':'s')+'? This cannot be undone.'))return;
  if(dirty)dropDraft();
  await commit(v=>{Vault.focus(v,'me');v.people=v.people.filter(p=>p.id!==id);});
  $('personBox').close();show(panel);note('Removed '+name+'.');
});
function chooseFile(id){
  replaceId=id;$('file').click();
}
$('import').onclick=()=>chooseFile(null);
$('category').onchange=()=>show(2);
$('file').onchange=safe(async()=>{
  const file=$('file').files[0],id=replaceId;
  $('file').value='';
  if(file)await addFile(file,id);
});
async function addFile(file,id){
  const kind=$('category').value;
  if(file.type==='application/pdf'){
    if(['Photo','Signature'].includes(kind))throw Error('Choose a photo or signature image.');
    await pdfDocument(file);
  }else{
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>15000000)throw Error('Choose a JPG, PNG or WebP up to 15 MB, or a PDF up to 25 MB.');
    const bitmap=await createImageBitmap(file);
    const pixels=bitmap.width*bitmap.height;bitmap.close();
    if(pixels>40000000)throw Error('Choose an image under 40 megapixels.');
  }
  const doc={...await encodeFile(file),kind,id:id||crypto.randomUUID()};
  const saved=await commitGuarded(v=>{
    const index=v.docs.findIndex(d=>d.id===id);
    if(index<0)v.docs.push(doc);
    else v.docs[index]=doc;
  },sensitiveKinds.includes(kind));
  if(!saved){note('File not added.');return false;}
  show(2);note('Saved '+doc.name);
  return true;
}
// Dropping outside the page must never navigate away from the vault.
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',safe(async e=>{
  const files=[...e.dataTransfer?.files||[]];
  if(!files.length||!data||$('guard').open||$('cropper').open)return;
  if(panel!==2&&!show(2))return;
  let count=0;
  for(const file of files){if(!await addFile(file,null))return;count++;}
  if(count>1)note('Saved '+count+' files as '+$('category').value+'.');
}));
function listFiles(){
  const docs=data.docs.filter(d=>d.kind===$('category').value);
  if(!docs.length)$('records').append(node('p','No files in this section yet.'));
  for(const doc of docs){
    const record=node('div'),tools=node('div'),preview=node('div');
    tools.className='bar';
    const file=fromDoc(doc),link=download(file);
    link.textContent='Download';
    tools.append(button('Preview',async()=>{
      if(preview.childNodes.length){preview.replaceChildren();return;}
      const image=node('img');image.alt=doc.name;
      image.src=doc.type==='application/pdf'?(await pdfDocument(file)).thumb:link.href;
      preview.append(image);
      if(doc.type==='application/pdf') preview.append(node('small','First page'));
    }),link,button('Rename',async()=>{
      const name=prompt('File name without extension',doc.name.replace(/\.[^.]+$/,''));
      if(!name?.trim())return;
      const suffix={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','application/pdf':'.pdf'}[doc.type];
      await commit(v=>v.docs.find(d=>d.id===doc.id).name=name.trim().replace(/[\\/:*?"<>|]/g,'-')+suffix);
      show(2);
    }),...(doc.type==='application/pdf'?[]:[button('Crop',async()=>{
      const crop=await askCrop(file,{save:true});
      if(crop)await addFile(crop.file,crop.replace?doc.id:null);
    })]),button('Replace',()=>chooseFile(doc.id)),button('Delete',async()=>{
      if(!confirm('Delete '+doc.name+' from this vault?'))return;
      await commit(v=>{v.docs=v.docs.filter(d=>d.id!==doc.id);
        for(const k in v.matches)if(v.matches[k]===doc.id)delete v.matches[k];});
      show(2);
    }));
    record.append(node('b',doc.name),node('small',kb(file)),preview,tools);$('records').append(record);
  }
}
function pass(){
  if($('secret').value!==$('repeat').value)throw Error('Passphrases do not match.');
  return $('secret').value;
}
$('unlock').onsubmit=safe(async()=>ready(await Vault.unlock($('phrase').value)));
$('lock').onclick=safe(async()=>{
  locked=true;
  await memory()?.remove('unlocked');
  announce('lock');await lockView();
});
$('keep').onchange=safe(async()=>{
  await commit(v=>v.keep=Number($('keep').value));
  await remember();show(3);
});
$('protect').onclick=safe(async()=>{
  await Vault.protect(data,pass(),false);await remember();announce('saved');show(3);note('Encrypted. Keep your passphrase somewhere safe.');
});
$('export').onclick=safe(async()=>{
  const backup=await Vault.protect(data,pass(),true);
  const link=download(new File([backup],'Dastavez.dastavez',{type:'application/octet-stream'}));
  link.click();$('secret').value=$('repeat').value='';note('Backup download requested.');
});
$('restore').onclick=()=>$('backup').click();
$('backup').onchange=safe(async()=>{
  const file=$('backup').files[0];$('backup').value='';
  if(!file)return;
  const result=await Vault.restore(await file.text(),$('secret').value);
  if(result){data=result;await remember();announce('saved');dropDraft();show(3);note('Backup restored and encrypted.');}
});
$('forget').onclick=safe(async()=>{await commit(v=>v.matches={});note('Field choices cleared.');});
function requirements(field){
  const text=field.hint;
  const dims=text.match(/(\d{1,5})\s*(?:px)?\s*[x×]\s*(\d{1,5})\s*(?:px)?/i);
  const size=text.match(/(?:(\d+(?:\.\d+)?)\s*(?:kb|mb)?\s*(?:to|[-–])\s*)?(\d+(?:\.\d+)?)\s*(kb|mb)\b/i);
  const unit=size?.[3].toLowerCase()==='mb'?1000:1;
  return {width:Number(dims?.[1]||0),height:Number(dims?.[2]||0),min:Number(size?.[1]||0)*unit,max:Number(size?.[2]||0)*unit};
}
async function prepareForSite(doc,field,active){
  const file=fromDoc(doc),rule=requirements(field);
  if(file.type==='application/pdf'){
    if(!rule.max||file.size<rule.max*1000)return file;
    if(!confirm('Make an image-only PDF? Text selection, links and digital signatures will be lost.'))throw Error('Compression cancelled.');
    return compressPDF({file,flatten:true},rule.max,active,note);
  }
  const jpegOnly=/jpe?g/i.test(field.accept+' '+field.hint)&&!/png|webp|image\/\*/i.test(field.accept);
  if(!rule.width&&(!rule.max||file.size<=rule.max*1000)&&(!jpegOnly||file.type==='image/jpeg')&&file.size>=rule.min*1000)return file;
  if(!rule.width){
    const img=await createImageBitmap(file);
    rule.width=img.width;rule.height=img.height;img.close();
  }
  if(rule.width*rule.height>40000000||rule.width>10000||rule.height>10000) throw Error('Image dimensions are too large.');
  rule.max||=15000;
  return resize({file},rule,doc.kind==='Photo'?'Photo':'Signature');
}
function accepts(field,mime,name){
  const types=field.accept.toLowerCase().split(',').map(v=>v.trim()).filter(Boolean);
  return !types.length||types.some(t=>t===mime||t===mime.split('/')[0]+'/*'||(t.startsWith('.')&&name.toLowerCase().endsWith(t)));
}
async function scan(){
  if(webMode)return portable();
  const version=++scanVersion;
  const active=()=>version===scanVersion&&!locked;
  const root=$('reviewList'),apply=$('apply');
  root.replaceChildren();$('copies').replaceChildren();$('fillSummary').hidden=true;
  $('origin').textContent='Looking for an open form…';
  apply.disabled=true;apply.textContent='Fill selected';
  let tab,frames;
  try{
    if(sourceId===null)[tab]=await api.tabs.query({active:true,currentWindow:true});
    else{
      tab=await api.tabs.get(sourceId).catch(()=>null);
      if(!tab){sourceClosed();return;}
      $('goto').hidden=false;showSource(tab);
    }
    const results=await api.scripting.executeScript({target:{tabId:tab.id,allFrames:true},func:siteFields});
    const main=results.find(r=>r.frameId===0)||results[0];
    if(!/^https?:/.test(main.result.url))throw Error();
    // Embedded forms count only when they belong to the site shown to the user.
    frames=[main,...results.filter(r=>r!==main&&r.result?.origin===main.result.origin)];
  }catch{
    if(active())$('origin').textContent=sourceId!==null&&!sourceName?'Dastavez cannot read this page yet. Go to the form and click the Dastavez button again. You can still manage your files here.':
      sourceId===null?'Open Dastavez on a website to fill it. You can still manage your files here.':
      'The form tab moved to a page Dastavez cannot read. Go to the form, click the Dastavez button there, then scan again here.';
    return;
  }
  if(!active())return;
  const origin=new URL(frames[0].result.url).origin;
  const found=frames.flatMap(frame=>frame.result.fields.map(field=>({frame,field})));
  $('origin').textContent=origin;
  const inputs=answersFor(data,data.active).map(a=>({id:'text:'+a.name,...a}));
  const docs=data.docs;
  if(!found.length){root.append(node('p','No empty supported fields here. If the form is embedded from another site, open it in its own tab.'));return;}
  const target=pick?.tabId===tab.id?frames.find(f=>(f.frameId||0)===pick.frameId):null;
  const picked=target&&found.find(({frame,field})=>frame===target&&field.i===target.result.focus);
  if(pick&&!picked)note('That box already has text or cannot be filled. Showing every field.');
  pick=null;
  const mappings=[],groups={};
  for(const [name,title] of [['ready','Ready to fill'],['choice','Needs your choice'],['rest','Not saved or skipped']]){
    groups[name]=node('details');groups[name].append(node('summary',title));
  }
  for(const {frame,field} of picked?[picked]:found){
    const files=field.type==='file';
    const options=files?docs:field.type==='checkbox'?inputs.filter(o=>/^(?:y|yes|true)$/i.test(o.value.trim())):inputs;
    const row=node('div'),menu=node('select');
    row.className='field';
    const label=node('label');label.append(node('span',field.label));
    menu.add(new Option('Skip',''));
    const key=JSON.stringify([origin,data.active,field.key,field.label,field.type]);
    // Choices made before unlinked labels were read are filed under the page's internal name.
    const learned=data.matches[key]??data.matches[JSON.stringify([origin,data.active,field.key,field.key,field.type])];
    const matches=[[],[],[]];
    for(const item of options){
      const name=files?item.kind:item.name;
      menu.add(new Option(files?name+' · '+item.name:name+(item.from?' ('+item.from+')':'')+' · '+item.value,item.id));
      matches[matchField(name,field)].push(item);
    }
    if(!files)menu.add(new Option('Type an answer…','type'));
    const best=matches[2].length?matches[2]:matches[1];
    // A profile's own answer beats a shared one with the same meaning.
    const own=best.filter(item=>item.own);
    const auto=best.length===1?best[0]:own.length===1?own[0]:null;
    if(learned===''||options.some(o=>o.id===learned))menu.value=learned;
    else menu.value=auto?.id||'';
    const group=menu.value?'ready':learned===''?'rest':best.length>1||(files&&docs.length)?'choice':'rest';
    label.append(menu);row.append(label);
    if(files){
      const r=requirements(field);
      row.append(node('small',[field.accept,r.width?r.width+' × '+r.height+' px':'',r.max?(r.min?r.min+'–':'Up to ')+r.max+' KB':''].filter(Boolean).join(' · ')||'No size limit detected'));
    }
    const mapping={frame,field,menu,key,options,files,group,row,crop:null,done:false,typed:()=>'',remember:()=>false};
    const preview=node('small');
    let refreshEntry=()=>{};
    const update=()=>{
      const value=options.find(o=>o.id===menu.value)?.value;
      const text=value&&fitValue(value,field);
      preview.textContent=text&&text!==value?'Will enter '+text:'';
      refreshEntry();
    };
    if(!files){
      const box=node('div'),entry=node(field.choices?'select':field.type==='textarea'?'textarea':'input');
      box.className='typed';
      if(field.choices){entry.add(new Option('Choose an answer',''));for(const choice of field.choices.split('\n'))entry.add(new Option(choice,choice));}
      else{if(field.type==='date')entry.type='date';entry.placeholder=field.format||'Type an answer';entry.autocomplete='off';}
      entry.setAttribute('aria-label','Answer for '+field.label);
      const keep=node('label'),tick=node('input');tick.type='checkbox';
      const name=answerName(field,data,data.active),saved=inputs.some(o=>o.name===name);
      keep.className='keep';
      keep.append(tick,(saved?'Replace saved ':'Remember as ')+name+(isShared(data,data.active,name)?' for all profiles':''));
      box.append(entry,keep);row.append(box);
      mapping.name=name;mapping.entry=entry;mapping.tick=tick;
      mapping.typed=()=>menu.value==='type'?entry.value.trim():'';
      mapping.remember=()=>!!mapping.typed()&&tick.checked;
      refreshEntry=()=>{
        box.hidden=!(menu.value==='type'||(group==='rest'&&!menu.value));
        keep.hidden=!mapping.typed();
      };
      entry.addEventListener('input',()=>{if(entry.value)menu.value='type';menu.dataset.changed='yes';if($('status').classList.contains('error'))note('');refreshEntry();sync();});
    }
    update();row.append(preview);
    menu.onchange=()=>{menu.dataset.changed='yes';mapping.crop=null;update();sync();if(menu.value==='type')mapping.entry.focus();};
    groups[group].append(row);mappings.push(mapping);
  }
  for(const group of Object.values(groups))if(group.childNodes.length>1)root.append(group);
  groups.ready.open=groups.choice.open=true;
  groups.rest.open=!!picked||!mappings.some(m=>m.group!=='rest');
  if(picked)root.append(button('Show every field',scan));
  let prepared=null;
  const chosen=()=>mappings.filter(m=>!m.done&&(m.menu.value==='type'?m.typed():m.menu.value));
  function count(){
    const ready=new Set(chosen()),left=mappings.filter(m=>!m.done&&!ready.has(m));
    const need=left.filter(m=>m.group==='choice'&&!m.menu.dataset.changed).length,done=mappings.filter(m=>m.done).length;
    $('fillSummary').textContent=[done&&done+' filled',ready.size+' ready',need&&need+(need===1?' needs':' need')+' your choice',left.length-need&&left.length-need+' not saved or skipped'].filter(Boolean).join(' · ');
    $('fillSummary').hidden=false;
  }
  function sync(){
    prepared=null;
    $('copies').replaceChildren();
    apply.disabled=!chosen().length;
    apply.textContent=chosen().some(m=>m.files)?'Prepare files':'Fill selected';
    count();
  }
  sync();
  if(!inputs.length&&!docs.length)note('Nothing saved yet. Type answers here and tick Remember, or start in Details.');
  apply.onclick=safe(async()=>{
    apply.disabled=filling=true;
    const lock=on=>{for(const m of mappings)for(const el of [m.menu,m.entry,m.tick])if(el)el.disabled=on||m.done;};
    lock(true);
    try{
      if(!prepared){
        // Check remembered dates first, so a mistake can be fixed before anything is filled.
        for(const m of chosen())if(m.remember()){
          m.saved=m.typed();
          if(datePreset(m.name)&&!(m.saved=dateToISO(m.saved,m.field.format)))throw Error('To remember '+m.name+', type the full date as '+(m.field.format||'DD/MM/YYYY')+'.');
        }
        const changes=[];
        $('copies').replaceChildren();
        for(const mapping of chosen()){
          const {field,options,files,menu}=mapping;
          if(mapping.typed()){changes.push({mapping,field,value:mapping.typed(),file:null});continue;}
          const source=options.find(o=>o.id===menu.value);
          if(!files){changes.push({mapping,field,value:fitValue(source.value,field),file:null});continue;}
          const file=await prepareForSite(mapping.crop||source,field,active);
          if(!active())return;
          const link=download(file);
          link.textContent=field.label+' · '+kb(file)+' ↓';
          $('copies').append(link);
          if(file.type.startsWith('image/')){
            const img=node('img');img.alt=field.label;img.src=link.href;$('copies').append(img,button('Adjust crop',async()=>{
              if(filling)return;
              const rule=requirements(field);
              const crop=await askCrop(fromDoc(source),{ratio:rule.width?rule.width/rule.height:null});
              if(!crop||!active())return;
              mapping.crop={...source,...await encodeFile(crop.file)};
              prepared=null;apply.disabled=false;apply.click();
            }));
          }
          if(!accepts(field,file.type,file.name)) throw Error('File type mismatch. Choose a different file or skip this field.');
          changes.push({mapping,field,file:await encodeFile(file),value:null});
        }
        if(!active())return;
        prepared=changes;
        if(changes.some(c=>c.file)){
          apply.textContent='Fill selected';
          note('Review your attachments, then fill.');
          return;
        }
      }
      const done=new Set();
      let current=false;
      for(const frame of frames){
        const part=prepared.filter(c=>c.mapping.frame===frame);
        if(!part.length)continue;
        const target=frame.documentId?{documentIds:[frame.documentId]}:{frameIds:[frame.frameId||0]};
        try{
          const [response]=await api.scripting.executeScript({target:{tabId:tab.id,...target},func:siteFields,
            args:[part.map(({field,value,file})=>({field,value,file})),frame.result.url,frame.result.marker]});
          if(!active())return;
          if(!response.result?.filled)continue;
          current=true;
          for(const c of part)if(response.result.filled.includes(c.field.i))done.add(c.mapping);
        }catch{ /* This frame was replaced. The count below reports what was skipped. */ }
      }
      if(!active())return;
      if(!current)throw Error('The page changed. Scan again.');
      const total=prepared.length;
      const corrected=mappings.filter(m=>!m.done&&m.menu.dataset.changed&&m.menu.value!=='type'&&(!m.menu.value||done.has(m)));
      const learned=[...done].filter(m=>m.remember());
      for(const m of done){m.done=true;m.row.classList.add('done');m.row.append(node('small','✓ Filled'));}
      prepared=null;count();
      let kept=true;
      if(corrected.length||learned.length)kept=await commitGuarded(v=>{
        for(const m of corrected)v.matches[m.key]=m.menu.value;
        for(const m of learned){setAnswer(v,v.active,m.name,m.saved);v.matches[m.key]='text:'+m.name;}
      },learned.some(m=>sensitiveName.test(m.name)));
      apply.textContent=chosen().some(m=>m.files)?'Prepare files':'Fill selected';
      note(done.size+' of '+total+' filled. '+(learned.length?(kept?'Remembered '+learned.length+'. ':'Nothing was remembered. '):'')+(done.size===total?'Review on the website.':'Check skipped fields or download your files.'));
    }finally{
      filling=false;
      if(active()){
        lock(false);
        apply.disabled=!chosen().length;
      }
    }
  });
}
$('scan').onclick=safe(scan);
// The form's own name leads, so several Dastavez tabs are easy to tell apart.
let sourceName='';
function showSource(tab,closed=false){
  const clean=text=>(text||'').replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
  let host='';
  try{host=new URL(tab.url).host;}catch{ /* Not readable without access. */ }
  const lost=closed||!host;
  if(!lost)sourceName=clean(tab.title)||host;
  const name=sourceName||'Form tab';
  const place=tab?'Tab '+(tab.index+1)+(inWindow||tab.windowId===ownWindow?'':' in another window'):'';
  $('source').hidden=false;$('source').classList.toggle('lost',lost);
  $('source').firstElementChild.textContent=(closed?'Closed: ':lost?'No access: ':'Filling: ')+name;
  $('source').firstElementChild.title=name;
  $('source').lastElementChild.textContent=[place,host].filter(Boolean).join(' · ');
  document.title=(closed?'Closed · ':lost?'No access · ':tab.index+1+' · ')+name+' | Dastavez';
}
let ownWindow=null;
async function refreshSource(){
  const tab=await api.tabs.get(sourceId).catch(()=>null);
  const own=await api.windows?.getCurrent().catch(()=>null);
  ownWindow=own?.id;inWindow=own?.type==='popup';
  $('detach').hidden=!inWindow;
  document.body.classList.toggle('windowed',inWindow);
  if(tab)showSource(tab);else sourceClosed();
}
function sourceClosed(){
  showSource(null,true);
  scanVersion++;
  $('reviewList').replaceChildren();$('copies').replaceChildren();$('fillSummary').hidden=true;
  $('origin').textContent='The form tab was closed. Your details and files are still here.';
  $('apply').disabled=true;$('goto').hidden=true;
}
$('detach').onclick=safe(async()=>{
  const [tab]=sourceId===null?await api.tabs.query({active:true,currentWindow:true}):[await api.tabs.get(sourceId).catch(()=>null)];
  if(!tab)throw Error('The form tab was closed.');
  const self=await api.tabs.getCurrent();
  // One full tab per form. Opening it twice returns to the first.
  const open=(await api.tabs.query({})).find(t=>{
    if(t.id===self?.id&&inWindow)return false;
    try{const url=new URL(t.url);return url.origin+url.pathname===api.runtime.getURL('popup.html')&&url.searchParams.get('tab')===String(tab.id);}catch{return false;}
  });
  if(open){
    await api.tabs.update(open.id,{active:true});
    await api.windows.update(open.windowId,{focused:true});
  }else{
    await draftJob; // Unsaved details move across with the view.
    if(dirty&&sourceId===null){
      const {draft}=await memory().get('draft');
      await memory().set({['draft:'+tab.id]:draft});
      dropDraft();await draftJob;
    }
    const params=new URLSearchParams({tab:tab.id,panel});
    await api.tabs.create({url:api.runtime.getURL('popup.html?'+params),windowId:tab.windowId,index:tab.index+1,openerTabId:tab.id});
    if(inWindow)await api.windows.update(tab.windowId,{focused:true});
  }
  window.close();
});
$('goto').onclick=safe(async()=>{
  const tab=await api.tabs.update(sourceId,{active:true});
  await api.windows.update(tab.windowId,{focused:true});
});
// Called once every script is loaded.
function startDetached(){
  if(sourceId===null)return;
  document.body.classList.add('portable','detached');
  safe(refreshSource)();
  api.tabs.onRemoved.addListener(id=>{if(id===sourceId)sourceClosed();});
  // Titles change while loading, and positions change as tabs move.
  let queued;
  const soon=()=>{clearTimeout(queued);queued=setTimeout(safe(refreshSource),100);};
  api.tabs.onUpdated.addListener(id=>{if(id===sourceId)soon();});
  for(const event of ['onMoved','onAttached','onCreated','onRemoved'])api.tabs[event].addListener(soon);
  addEventListener('focus',soon);
  api.tabs.onUpdated.addListener((id,change)=>{
    if(id!==sourceId||change.status!=='complete'||!data||panel!==0||filling)return;
    // Never throw away choices the person already made.
    if(touched())note('The form page changed. Scan again before filling.');
    else safe(scan)();
  });
  // The toolbar button or right-click entry was used again for this form.
  api.runtime.onMessage.addListener(message=>{
    if(message?.open!==sourceId||!data)return;
    safe(async()=>{
      const saved=await memory().get('pick');
      await memory().remove('pick');
      if(saved.pick?.tabId===sourceId)pick=saved.pick;
      await refreshSource();
      if(pick||(panel===0&&!touched()&&!filling))show(0);
    })();
  });
  // Unlike the popup this page stays open, so activity extends the lock timer.
  let last=Date.now();
  for(const type of ['pointerdown','keydown'])addEventListener(type,()=>{
    if(data&&Vault.encrypted()&&Date.now()-last>30000){last=Date.now();safe(remember)();}
  });
}
globalThis.chrome?.storage?.onChanged.addListener((changes,area)=>{
  if(area==='session'&&changes.unlocked&&!changes.unlocked.newValue&&data&&!locked&&Vault.encrypted()&&keepMinutes()){
    locked=true;clearView();location.reload();
  }
});
