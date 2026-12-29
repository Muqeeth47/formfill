const tabId=Number(new URLSearchParams(location.search).get('tab'));
if(location.protocol==='chrome-extension:'&&Number.isSafeInteger(tabId)&&tabId>0){
  const target=$('target');
  target.hidden=false;
  document.querySelector('.source').replaceWith(target);
  $('closeReview').onclick=()=>$('review').close();
  target.onclick=async()=>{
    if(busy) return;
    const token=run;
    const sources=[];
    if(personal.has(current)){
      profiles[current][2].forEach((value,i)=>{
        if(value) sources.push({name:profiles[current][1][i],value:$('field-'+i).value||value});
      });
    }
    const files=$('attachments').files;
    Array.from(files).forEach((file,i)=>{
      const name=profiles[current][4][i];
      if(documents[name].personal) sources.push({name,file});
    });
    if(!sources.length){
      caption('Add your details or prepare your own files first.');
      $('edit').click();
      return;
    }
    try{
      const [scan]=await chrome.scripting.executeScript({target:{tabId},func:siteFields});
      if(run!==token) return;
      const {url,fields}=scan.result;
      $('site').textContent=new URL(url).origin;
      const rows=$('reviewRows');
      rows.replaceChildren();
      const mappings=sources.map(source=>{
        const row=document.createElement('label');
        row.textContent=source.name+' · '+(source.file?source.file.name:source.value);
        const menu=document.createElement('select');
        menu.add(new Option('Skip',''));
        const candidates=fields.filter(field=>(field.type==='file')===Boolean(source.file));
        const matches=candidates.filter(f=>sameLabel(source.name,f.label));
        for(const field of candidates) menu.add(new Option((field.i+1)+'. '+field.label,String(field.i)));
        if(matches.length===1) menu.value=String(matches[0].i);
        row.append(menu);
        rows.append(row);
        return {source,menu};
      });
      const sync=()=>{
        const ids=mappings.map(m=>m.menu.value).filter(Boolean);
        $('send').disabled=!ids.length||new Set(ids).size!==ids.length;
        $('send').textContent=!fields.length?'No empty fields found':!ids.length?'Pick a field above':$('send').disabled?'Choose different fields':'Fill selected fields';
      };
      rows.onchange=sync;
      sync();
      $('review').showModal();
      $('confirmSite').onsubmit=async e=>{
        e.preventDefault();
        $('send').disabled=true;
        try{
          const changes=[];
          for(const {source,menu} of mappings){
            if(!menu.value) continue;
            changes.push({field:fields.find(f=>f.i===Number(menu.value)),value:source.value||null,file:source.file?await encodeFile(source.file):null});
          }
          if(!$('review').open||run!==token) return;
          const [response]=await chrome.scripting.executeScript({target:{tabId,documentIds:[scan.documentId]},func:siteFields,args:[changes,url,scan.result.marker]});
          if(!response.result?.filled) throw Error();
          const n=response.result.filled.length;
          caption(n+' of '+changes.length+' filled. '+(n===changes.length?'Review on the site.':'Check skipped fields or download files.'));
          if(n===changes.length) await chrome.tabs.update(tabId,{active:true});
        }catch{caption('Site changed or unavailable. Reopen from the site.');}
        finally{$('review').close();}
      };
    }catch{caption('Open Dastavez from a regular website first.');}
  };
  $('review').onclose=()=>{$('reviewRows').replaceChildren();$('confirmSite').onsubmit=null;};
}

