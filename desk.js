const profiles = [
  ['Government application',['Legal name','Date of birth','City','Occupation'],['Riya Rao','14 June 2001','Kurnool','Designer'],'Photo \u00b7 JPG \u00b7 350 × 450 px \u00b7 20–50 KB',['Photo','Signature']],
  ['Job application',['Full name','Portfolio','Expected CTC','Notice period'],['Riya Rao','riya.example','₹8 lakh','30 days'],'Resume \u00b7 PDF \u00b7 under 2 MB',['Resume']],
  ['Scholarship form',['Student','Institution','Roll number','GPA'],['Riya Rao','River College','RC-221','8.7 / 10'],'Transcript \u00b7 PDF \u00b7 under 2 MB',['Transcript']],
  ['Custom form',['Name','Project','Role','City'],['Riya Rao','Paper Club','Illustrator','Kurnool'],'Choose a file',['Certificate']]
];
const $ = id => document.getElementById(id);
const tabs = [...document.querySelectorAll('nav button')];
const documents = samples();
const originals={...documents};
const examples=structuredClone(profiles);
const personal=new Map();
const portraitImg = document.querySelector('.photo img');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let current=-1, run=0, inspection=0, selected, previewURL, customURL, busy=false;
let downloadURLs=[];
const caption = text => $('caption').textContent=text;
const wait = ms => new Promise(resolve=>setTimeout(resolve,reduced.matches?0:ms));
function cancel(){
  run++;
  busy=false;
  $('work').hidden=true;
  $('piece').replaceChildren();
  $('piece').getAnimations().forEach(a=>a.cancel());
  $('stamp').hidden=true;
  $('fill').textContent='Fill form →';
  $('attachments').value='';
  $('downloads').replaceChildren();
  $('downloads').hidden=true;
  $('requirement').hidden=false;
  downloadURLs.forEach(url=>URL.revokeObjectURL(url));
  downloadURLs=[];
}
function choose(index){
  const slide=current!==-1;
  $("requirement").removeAttribute("title");
  cancel();
  current=index;
  tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(index===i)));
  const [title,labels,values,,needed]=profiles[index];
  $('title').textContent=title;
  document.querySelector('.heading small').textContent=personal.has(index)?'LOCAL':'SAMPLE';
  document.querySelector('.pocket b').textContent=values[0]||'My files';
  $('requirement').textContent=(index===3?'Choose file \u00b7 '+needed[0]:profiles[index][3])+' ↗';
  refreshLimits();
  $('fields').replaceChildren();
  labels.forEach((name,i)=>{
    const row=document.createElement('div');
    const label=document.createElement('label');
    const input=document.createElement('input');
    input.id='field-'+i;
    input.autocomplete='off';
    label.htmlFor=input.id;
    label.textContent=name;
    if(index===3){
      label.contentEditable='plaintext-only';
      label.setAttribute('aria-label','Edit label '+(i+1));
      label.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.focus();}};
      label.onpaste=e=>{e.preventDefault();label.textContent=e.clipboardData.getData('text/plain').slice(0,24);cancel();};
    }
    row.append(label,input);
    $('fields').append(row);
  });
  caption(['Can you get this photo under '+limits.Photo.max+' KB?','A résumé, without the file hunt.','This one needs a transcript.','Edit the labels and pick a file.'][index]);
  if(slide&&!reduced.matches) document.querySelector('.sheet').animate([{translate:'30px 0',opacity:.4},{translate:'0 0',opacity:1}],{duration:260});
}
function preview(doc){
  if(doc.thumb){const image=new Image(); image.src=doc.thumb; image.alt="PDF first page"; return image;}
  if(doc.lines){
    const page=document.createElement('div');
    page.className='mini';
    doc.lines.forEach(line=>{
      const item=document.createElement('span');
      item.textContent=line;
      page.append(item);
    });
    return page;
  }
  const img=new Image();
  img.src=previewURL;
  img.alt=doc.file.name;
  return img;
}
async function inspect(name){
  if(busy) cancel();
  const token=++inspection;
  selected=name;
  if(!$('drawer').open) $('drawer').showModal();
  for(const item of $('list').children) item.setAttribute('aria-pressed',String(item.textContent===name));
  const picture=['Photo','Signature'].includes(name);
  $('upload').accept=picture?'image/jpeg,image/webp,image/png':'application/pdf';
  $('replace').textContent=picture?'Choose '+name.toLowerCase():'Choose PDF';
  $('use').textContent=current===3?'Use this file':name==='Photo'?'Resize & fill':'Fill with '+name;
  $('use').disabled=true;
  $('save').hidden=true;
  $('preview').replaceChildren();
  $('filename').textContent=name;
  $('spec').textContent='Opening…';
  try{
    const doc=await documents[name];
    if(token!==inspection) return;
    URL.revokeObjectURL(previewURL);
    previewURL=URL.createObjectURL(doc.file);
    $('preview').append(preview(doc));
    $('filename').textContent=doc.file.name;
    $('spec').textContent=(doc.width?doc.width+' × '+doc.height+' px \u00b7 ':'PDF \u00b7 ')+kb(doc.file);
    if(doc.pages) $('spec').textContent=doc.pages+' pp · '+kb(doc.file);
    $('save').href=previewURL;
    $('save').download=doc.file.name;
    $('save').hidden=false;
    $('use').disabled=false;
  }catch{ $('spec').textContent='Could not open this file.'; }
}
for(const name of Object.keys(documents)){
  const item=document.createElement('button');
  item.textContent=name;
  item.onclick=()=>inspect(name);
  $('list').append(item);
}
$('back').onclick=()=>$('drawer').close();
$('drawer').onclose=()=>{inspection++;URL.revokeObjectURL(previewURL);};
$('replace').onclick=()=>$('upload').click();
$('upload').onchange=async()=>{
  const file=$('upload').files[0];
  $('upload').value='';
  if(!file) return;
  const token=++inspection;
  $('use').disabled=true;
  try{
    if(!["Photo","Signature"].includes(selected)){
      const doc=await pdfDocument(file);
      if(token!==inspection) return;
      cancel(); documents[selected]=doc; inspect(selected); return;
    }
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000) throw Error();
    const bitmap=await createImageBitmap(file);
    const {width,height}=bitmap;
    bitmap.close();
    if(token!==inspection) return;
    if(width*height>40000000) throw Error();
    cancel();
    if(selected==="Photo"){
    URL.revokeObjectURL(customURL);
    customURL=URL.createObjectURL(file);
    portraitImg.src=customURL;
    }
    documents[selected]={file,width,height,personal:true};
    inspect(selected);
  }catch(error){
    if(token===inspection){
      $('spec').textContent=['Photo','Signature'].includes(selected)?'Try JPG, PNG or WebP under 15 MB / 40 MP.':error.message.startsWith('Choose')?error.message:'Try a readable, unlocked PDF.';
      $('use').disabled=false;
    }
  }
};
$('use').onclick=()=>{
  if(!confirmFlatten(selected)) return;
  $('drawer').close();
  if(current===3||['ID','Certificate'].includes(selected)){
    profiles[3][4]=[selected];
    if(current!==3) choose(3);
    $('requirement').textContent='Choose file \u00b7 '+selected+' ↗';
  }else{
    const index=profiles.findIndex(profile=>profile[4].includes(selected));
    if(current!==index) choose(index);
  }
  start();
};
for(const [selector,name] of [['.photo','Photo'],['.signature','Signature'],['.resume','Resume'],['.pocket'],['#open'],['#requirement']]){
  document.querySelector(selector).onclick=()=>inspect(name||profiles[current][4][0]);
}
function point(element){
  const box=element.getBoundingClientRect();
  const stage=$('work').getBoundingClientRect();
  return 'translate('+(box.left+box.width/2-stage.left-stage.width/2)+'px,'+
    (box.top+box.height/2-stage.top-stage.height/2)+'px) scale(.3)';
}
async function fly(element,inwards){
  if(reduced.matches) return;
  const frames=[{transform:point(element),opacity:.25},{transform:'none',opacity:1}];
  const animation=$('piece').animate(inwards?frames:frames.reverse(),{duration:380,easing:'ease-in-out'});
  await animation.finished.catch(()=>{});
}
async function start(){
  cancel();
  for(const key of profiles[current][4]) if(!confirmFlatten(key)) return;
  const token=run;
  const active=()=>token===run;
  const [,labels,values,,needed]=profiles[current];
  busy=true;
  $('fill').textContent='Stop';
  try{
    for(let i=0;i<labels.length;i++){
      const input=$('field-'+i);
      if(input.value.trim()) continue;
      if(!values[i]) continue;
      input.value=values[i];
      for(const type of ['input','change']) input.dispatchEvent(new Event(type,{bubbles:true}));
      if(!reduced.matches) input.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],{duration:190});
      await wait(215);
      if(!active()) return;
    }
    const transfer=new DataTransfer();
    for(const name of needed){
      const doc=await documents[name];
      if(!active()) return;
      const source=document.querySelector(({Photo:'.photo',Signature:'.signature',Resume:'.resume'})[name]||'.pocket');
      const piece=$('piece');
      piece.replaceChildren();
      if(doc.thumb||doc.lines) piece.append(preview(doc));
      else{
        const img=new Image();
        const url=URL.createObjectURL(doc.file);
        try{img.src=url;await img.decode();}finally{URL.revokeObjectURL(url);}
        if(!active()) return;
        piece.append(img);
      }
      $('work').hidden=false;
      piece.classList.toggle('crop',name==='Photo');
      $('measure').textContent=name+' \u00b7 '+kb(doc.file);
      caption(name==='Photo'?'Cropping to '+limits.Photo.width+' × '+limits.Photo.height+' pixels…':'Preparing '+name+'…');
      await fly(source.offsetWidth?source:$('open'),true);
      if(!active()) return;
      const file=await prepare(name,doc,active,msg=>$('measure').textContent=msg);
      if(!active()) return;
      $('measure').textContent=file!==doc.file?kb(doc.file)+' → '+kb(file):file.name;
      await wait(name==='Photo'?840:410);
      if(!active()) return;
      await fly($('requirement'),false);
      if(!active()) return;
      $('work').hidden=true;
      transfer.items.add(file);
    }
    $('attachments').files=transfer.files;
    if($('attachments').files.length!==needed.length) throw Error('Attachment failed. Try again.');
    $('attachments').dispatchEvent(new Event('input',{bubbles:true}));
    $('attachments').dispatchEvent(new Event('change',{bubbles:true}));
    Array.from(transfer.files).forEach((file,i)=>{
      const link=document.createElement('a');
      link.href=URL.createObjectURL(file);
      downloadURLs.push(link.href);
      link.download=file.name;
      link.textContent='↓ '+needed[i]+' '+kb(file);
      link.title='Download '+file.name;
      $('downloads').append(link);
    });
    $('downloads').hidden=false;
    $('requirement').hidden=true;
    $('stamp').hidden=false;
    $('fill').textContent='Try again ↺';
    busy=false;
    caption('Ready to review. Nothing submitted.');
  }catch(error){
    if(!active()) return;
    cancel();
    const message=/^(Outside|Use a PDF|Allow)/.test(error.message)?error.message:'Could not prepare that file. Try again.';
    caption(message);
    $('requirement').textContent=message.startsWith('Outside')?'Outside limits. Change file ↗':'Check file ↗';
    $('requirement').title=message;
  }
}
tabs.forEach((tab,i)=>tab.onclick=()=>{if(i!==current) choose(i);});
$('fields').oninput=e=>{if(busy && !e.isTrusted) return; cancel();caption('Your edits stay. I’ll fill the blanks.');};
$('fill').onclick=()=>{
  if(busy||!$('stamp').hidden) choose(current);
  else start();
};
$('reset').onclick=()=>{
  Object.assign(documents,originals);
  personal.clear(); limits=structuredClone(defaults);
  examples.forEach((p,i)=>profiles[i]=structuredClone(p));
  $('preview').replaceChildren(); $('profileRows').replaceChildren(); $('reviewRows').replaceChildren();
  URL.revokeObjectURL(customURL);
  portraitImg.src='portrait.svg';
  profiles[3][4]=['Certificate'];
  choose(current);
};
$('privacy').onclick=()=>$('info').showModal();


