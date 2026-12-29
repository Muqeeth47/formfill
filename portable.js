'use strict';
// Standalone vault for browsers without extension APIs.
function portable(){
  $('origin').textContent='Copy an answer or prepare a file.';
  const root=$('reviewList');root.replaceChildren();
  const answers=answersFor(data,data.active);
  if(!answers.length)root.append(node('p','Start in Details. Add only what you want to reuse.'));
  for(const {name:label,value,from} of answers){
    const name=from?label+' ('+from+')':label;
    const row=node('div'),field=node('textarea');
    field.readOnly=true;field.value=value;field.rows=1;field.setAttribute('aria-label',name);
    row.append(node('b',name),field,button('Copy',async()=>{
      field.focus();field.select();
      try{await navigator.clipboard.writeText(value);note('Copied '+name+'.');}
      catch{note('Text selected. Use your device’s Copy command.');}
    }));root.append(row);
  }
  if(data.docs.length){
    const select=node('select');select.setAttribute('aria-label','Saved document');
    for(const doc of data.docs)select.add(new Option(doc.kind+' · '+doc.name,doc.id));
    const form=node('form'),sizes=node('div'),output=node('div');
    let cropped=null;
    function refresh(){
      cropped=null;
      sizes.replaceChildren();output.replaceChildren();
      const doc=data.docs[select.selectedIndex],pdf=doc.type==='application/pdf';
      crop.hidden=pdf;
      const rule=pdf?defaults.PDF:doc.kind==='Signature'?defaults.Signature:defaults.Photo;
      for(const [key,val] of Object.entries(rule)){
        const label=node('label',({width:'Width (px)',height:'Height (px)',min:'Minimum KB',max:'Maximum KB'})[key]);
        const input=node('input');input.type='number';input.name=key;input.min=key==='min'?0:1;
        input.max=['width','height'].includes(key)?4096:25000;input.required=true;input.value=val;
        label.append(input);sizes.append(label);
      }
      output.append(download(fromDoc(doc)));
    }
    const crop=button('Crop',async()=>{
      const doc=data.docs[select.selectedIndex],size=new FormData(form);
      const width=Number(size.get('width')),height=Number(size.get('height'));
      const result=await askCrop(fromDoc(doc),{ratio:width>0&&height>0?width/height:null});
      if(!result||data.docs[select.selectedIndex]!==doc)return;
      cropped=result.file;form.requestSubmit();
    });
    select.onchange=refresh;refresh();
    const submit=node('button','Prepare copy');submit.className='key';
    form.append(select,sizes,crop,submit,output);
    form.onsubmit=safe(async()=>{
      const version=scanVersion;
      const doc=data.docs[select.selectedIndex],file=cropped||fromDoc(doc);
      const rule=Object.fromEntries(Array.from(new FormData(form),([k,v])=>[k,Number(v)]));
      if(rule.min>rule.max)throw Error('Increase the maximum size.');
      const pdf=file.type==='application/pdf';
      if(pdf&&file.size>=rule.max*1000&&!confirm('Flatten to an image-only copy? This removes selectable text, links and digital signatures.'))return;
      submit.disabled=true;
      try{
        const result=pdf?await compressPDF({file,flatten:true},rule.max,()=>version===scanVersion,note):await resize({file},rule,doc.kind==='Photo'?'Photo':'Signature');
        if(version!==scanVersion||data.docs[select.selectedIndex]!==doc)return;
        output.replaceChildren(node('p',kb(file)+' → '+kb(result)),download(result));
        note('Copy ready. Your original stays in Files.');
      }finally{submit.disabled=false;}
    });
    root.append(form);
  }
  note('Use this browser on this device to return to your vault.');
}
if(webMode){
  document.body.classList.add('portable','web');
  $('home').hidden=false;
  tabs[0].textContent='Use';
  $('fillPage').querySelector('h2').textContent='Your desk';
  $('fillPage').querySelector('p').textContent='Saved in this browser, and still here after you refresh or close the page. Clearing browsing data can erase it, so keep a backup.';
  $('fillPage').querySelector('.bar').hidden=true;
  $('security').querySelector('p:nth-of-type(2)').textContent='Back up before clearing browser data. There is no passphrase recovery.';
  $('import').textContent='+ Add a file';
  const aside=node('small','Web vault · separate from the extension');aside.id='aside';$('desk').before(aside);
}
startDetached();
safe(async()=>ready(await openVault()))();
