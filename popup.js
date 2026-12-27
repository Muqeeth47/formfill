'use strict';
const $=id=>document.getElementById(id);
const sections=['fillPage','editor','cabinet','security'];
const tabs=[...document.querySelectorAll('nav button')];
const templates=[
 ['Legal name','Date of birth','Father name','Mother name','Address','City','State','PIN code','ID number','Email','Phone'],
 ['Full name','Email','Phone','LinkedIn','GitHub','Portfolio','Current CTC','Expected CTC','Notice period','Cover note'],
 ['Full name','Email','Phone','Institution','GPA','Roll number','Course'],
 []
];
let data,panel=0,replaceId,scanVersion=0,dirty=false,locked=false;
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
  for(const id of ['secret','repeat','phrase','backup','file']) $(id).value='';
  $('apply').disabled=true;$('apply').onclick=null;
}
async function commit(change){
  const next=structuredClone(data);
  change(next);
  await Vault.save(next);
  data=next;
}
function show(index){
  if(dirty && !confirm('Discard unsaved details?')) return false;
  dirty=false;
  clearView();
  panel=index;
  tabs.forEach((tab,i)=>{
    tab.setAttribute('aria-pressed',String(i===index));
    $(sections[i]).hidden=i!==index;
    $(sections[i]).scrollTop=0;
  });
  $('kind').hidden=index>=2;
  $('kind').value=String(data.active);
  $('kind').selectedIndex=data.active;
  $('lock').hidden=!Vault.encrypted();
  note(Vault.encrypted()?'Locked when you close this popup.':'Saved only in this browser. Encryption is off.');
  if(index===0) safe(scan)();
  if(index===1){
    const saved=data.profiles[data.active];
    const fields=saved.length?saved:templates[data.active].map(k=>[k,'']);
    fields.forEach(([name,value])=>addRow(name,value));
    if(!fields.length)addRow();
  }
  if(index===2) listFiles();
  if(index===3){
    $('state').textContent=Vault.encrypted()?'Your vault is encrypted.':'Your vault is stored locally without encryption.';
    $('protect').textContent=Vault.encrypted()?'Change passphrase':'Encrypt vault';
  }
  return true;
}
function ready(value){
  data=value;
  $('unlock').hidden=!!value;$('desk').hidden=!value;
  if(value) show(0);
  else{note('Enter your passphrase to continue.');$('phrase').focus();}
}
tabs.forEach((t,i)=>t.onclick=()=>show(i));
$('kind').onchange=safe(async()=>{
  const index=$('kind').selectedIndex;
  $('kind').selectedIndex=data.active;
  if(dirty&&!confirm('Discard unsaved details?'))return;
  await commit(v=>v.active=index);dirty=false;show(panel);
});
function addRow(name='',value=''){
  const row=node('div');row.className='bar';
  const key=node('input'),input=node('input');
  key.placeholder='Field name';key.value=name;key.maxLength=80;
  key.setAttribute('aria-label','Field name');
  input.placeholder='Your answer';input.value=value;input.maxLength=5000;
  input.setAttribute('aria-label',name||'Your answer');
  if(name==='Date of birth')input.type='date';
  for(const el of [key,input]){el.autocomplete='off';el.oninput=()=>dirty=true;}
  const remove=button('Remove',()=>{row.remove();dirty=true;});
  row.append(key,input,remove);$('rows').append(row);
  return key;
}
$('add').onclick=()=>{dirty=true;addRow().focus();};
$('detailsForm').onsubmit=safe(async()=>{
  const rows=Array.from($('rows').children,row=>Array.from(row.querySelectorAll('input'),i=>i.value.trim())).filter(([k,v])=>k||v);
  if(rows.some(([k])=>!k)||new Set(rows.map(([k])=>k.toLowerCase())).size!==rows.length) throw Error('Give every field a distinct name.');
  await commit(v=>v.profiles[v.active]=rows);
  dirty=false;show(0);note('Profile saved.');
});
function chooseFile(id){
  replaceId=id;$('file').click();
}
$('import').onclick=()=>chooseFile(null);
$('category').onchange=()=>show(2);
$('file').onchange=safe(async()=>{
  const file=$('file').files[0],kind=$('category').value,id=replaceId;
  $('file').value='';
  if(!file)return;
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
  await commit(v=>{
    const index=v.docs.findIndex(d=>d.id===id);
    if(index<0)v.docs.push(doc);
    else v.docs[index]=doc;
  });
  show(2);note('Saved '+doc.name);
});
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
    }),button('Replace',()=>chooseFile(doc.id)),button('Delete',async()=>{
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
$('lock').onclick=()=>{locked=true;clearView();location.reload();};
$('protect').onclick=safe(async()=>{
  await Vault.protect(data,pass(),false);show(3);note('Encrypted. Reopen to unlock.');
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
  if(result){data=result;show(3);note('Backup restored and encrypted.');}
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
  const version=++scanVersion;
  const active=()=>version===scanVersion&&!locked;
  const root=$('reviewList'),apply=$('apply');
  root.replaceChildren();$('copies').replaceChildren();
  $('origin').textContent='Looking for an open form…';
  apply.disabled=true;apply.textContent='Fill selected';
  let tab,scan;
  try{
    [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    [scan]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:siteFields});
    if(!/^https?:/.test(scan.result.url))throw Error();
  }catch{
    if(active())$('origin').textContent='Open Dastavez on a website to fill it. You can still manage your files here.';
    return;
  }
  if(!active())return;
  const {fields,url}=scan.result,origin=new URL(url).origin;
  $('origin').textContent=origin;
  const inputs=data.profiles[data.active].filter(([,value])=>value).map(([name,value])=>({name,value,id:'text:'+name}));
  const docs=data.docs;
  if(!fields.length){root.append(node('p','No empty supported fields here. For embedded forms, use a file download.'));return;}
  const mappings=[];
  for(const field of fields){
    const files=field.type==='file';
    const options=files?docs:inputs;
    const row=node('div'),menu=node('select');
    const label=node('label',field.label);
    menu.add(new Option('Skip',''));
    const key=JSON.stringify([origin,data.active,field.key,field.label,field.type]);
    const remembered=data.matches[key];
    const matches=[];
    for(const item of options){
      const name=files?item.kind:item.name;
      menu.add(new Option(files?name+' · '+item.name:name+' · '+item.value,item.id));
      const clean=field.label.replace(/\d+\s*(?:px|x|×|kb|mb).*$/i,'').replace(/\s*[(\[].*$/,'').trim();
      if(sameLabel(name,clean)||sameLabel(name,field.key))matches.push(item.id);
    }
    if(remembered!==undefined)menu.value=remembered;
    else if(matches.length===1)menu.value=matches[0];
    label.append(menu);row.append(label);
    if(files){
      const r=requirements(field);
      row.append(node('small',[field.accept,r.width?r.width+' × '+r.height+' px':'',r.max?(r.min?r.min+'–':'Up to ')+r.max+' KB':''].filter(Boolean).join(' · ')||'No size limit detected'));
    }
    menu.onchange=()=>{menu.dataset.changed='yes';sync();};
    root.append(row);mappings.push({field,menu,key,options,files});
  }
  let prepared=null;
  const chosen=()=>mappings.filter(m=>m.menu.value);
  function sync(){
    prepared=null;
    $('copies').replaceChildren();
    apply.disabled=!chosen().length;
    apply.textContent=chosen().some(m=>m.files)?'Prepare files':'Fill selected';
  }
  sync();
  if(!inputs.length&&!docs.length)note('Start with Details or Files, then return to Fill.');
  apply.onclick=safe(async()=>{
    apply.disabled=true;
    for(const m of mappings)m.menu.disabled=true;
    try{
      if(!prepared){
        const changes=[];
        $('copies').replaceChildren();
        for(const {field,options,files,menu} of chosen()){
          const source=options.find(o=>o.id===menu.value);
          if(!files){changes.push({field,value:source.value,file:null});continue;}
          const file=await prepareForSite(source,field,active);
          if(!active())return;
          const link=download(file);
          link.textContent=field.label+' · '+kb(file)+' ↓';
          $('copies').append(link);
          if(file.type.startsWith('image/')){
            const img=node('img');img.alt=field.label;img.src=link.href;$('copies').append(img);
          }
          if(!accepts(field,file.type,file.name)) throw Error('File type mismatch. Choose a different file or skip this field.');
          changes.push({field,file:await encodeFile(file),value:null});
        }
        if(!active())return;
        prepared=changes;
        if(changes.some(c=>c.file)){
          apply.textContent='Fill selected';
          note('Review your attachments, then fill.');
          return;
        }
      }
      const [response]=await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[scan.documentId]},func:siteFields,args:[prepared,url]});
      if(!active())return;
      const filled=response.result?.filled;
      if(!filled)throw Error('The page changed. Scan again.');
      const count=prepared.length;
      const corrected=mappings.filter(m=>m.menu.dataset.changed&&(!m.menu.value||filled.includes(m.field.i)));
      if(corrected.length)await commit(v=>{for(const m of corrected)v.matches[m.key]=m.menu.value;});
      for(const m of mappings)if(filled.includes(m.field.i))m.menu.value='';
      prepared=null;
      apply.textContent=chosen().some(m=>m.files)?'Prepare files':'Fill selected';
      note(filled.length+' of '+count+' filled. '+(filled.length===count?'Review on the website.':'Check skipped fields or download your files.'));
    }finally{
      if(active()){
        for(const m of mappings)m.menu.disabled=false;
        apply.disabled=!chosen().length;
      }
    }
  });
}
$('scan').onclick=safe(scan);
safe(async()=>ready(await Vault.init()))();
