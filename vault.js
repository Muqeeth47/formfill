// One atomic revision covers profiles, files and learned field assignments.
// The unlocked CryptoKey lives only in this popup.
const Vault=(()=>{
  const enc=new TextEncoder(), dec=new TextDecoder();
  const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
  const b64=data=>{
    const u=new Uint8Array(data),pieces=[];
    for(let i=0;i<u.length;i+=24576) pieces.push(btoa(String.fromCharCode(...u.subarray(i,i+24576))));
    return pieces.join('');
  };
  const binary=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const empty=()=>({version:1,profiles:[[],[],[],[]],docs:[],matches:{},active:0});
  let db,revision=0,key=null,salt=null;
  async function derive(pass,s){
    const base=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:binary(s),iterations:600000,hash:'SHA-256'},base,
      {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function seal(data,k,s){
    const iv=bytes(12);
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,enc.encode(JSON.stringify(data)));
    return {format:'dastavez-1',salt:s,iv:b64(iv),cipher:b64(cipher)};
  }
  function validate(data){
    const str=v=>typeof v==='string';
    if(data?.version!==1||!Array.isArray(data.profiles)||data.profiles.length!==4||
       !data.profiles.every(p=>Array.isArray(p)&&p.every(row=>Array.isArray(row)&&row.length===2&&row.every(str)))||
       ![0,1,2,3].includes(data.active)||!data.matches||typeof data.matches!=='object'||Array.isArray(data.matches)||
       !Object.values(data.matches).every(str)||!Array.isArray(data.docs)||
       !data.docs.every(d=>d&&['Photo','Signature','Resume','ID','Transcript','Certificate'].includes(d.kind)&&
       str(d.id)&&str(d.name)&&str(d.data)&&['image/jpeg','image/png','image/webp','application/pdf'].includes(d.type))){
      throw Error('Invalid backup format.');
    }
    return data;
  }
  async function open(box,pass){
    if(box?.format!=='dastavez-1') throw Error('Choose an encrypted Dastavez backup.');
    try{
      const k=await derive(pass,box.salt);
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:binary(box.iv)},k,binary(box.cipher));
      return {data:validate(JSON.parse(dec.decode(plain))),key:k,salt:box.salt};
    }catch{throw Error('Wrong passphrase or damaged file. Nothing was changed.');}
  }
  async function init(){
    db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('dastavez',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('local');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    const record=await new Promise((resolve,reject)=>{
      const req=db.transaction('local').objectStore('local').get('desk');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    revision=record?.revision||0;
    if(record?.box) return null;
    return validate(record?.plain||empty());
  }
  async function unlock(pass){
    const record=await new Promise((resolve,reject)=>{
      const req=db.transaction('local').objectStore('local').get('desk');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    const result=await open(record.box,pass);
    revision=record.revision; key=result.key;salt=result.salt;
    return result.data;
  }
  async function save(data,k=key,s=salt){
    validate(data);
    const expected=revision;
    const record=k?{box:await seal(data,k,s)}:{plain:data};
    record.revision=expected+1;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('local','readwrite');
      const store=tx.objectStore('local');
      const get=store.get('desk');
      let stale=false;
      get.onsuccess=()=>{
        if((get.result?.revision||0)!==expected){stale=true;tx.abort();return;}
        store.put(record,'desk');
      };
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(Error(stale?'Vault changed. Reopen it before editing.':'Save failed. Check available disk space.'));
    });
    revision=record.revision;key=k;salt=s;
  }
  async function protect(data,pass,exportOnly){
    if(pass.length<12) throw Error('Use at least 12 characters.');
    const s=b64(bytes(16)),k=await derive(pass,s);
    if(exportOnly) return JSON.stringify(await seal(data,k,s));
    await save(data,k,s);
  }
  async function restore(text,pass){
    const result=await open(JSON.parse(text),pass);
    if(!confirm('Replace your local files, details and field choices with this backup? It will use the backup passphrase.')) return;
    await save(result.data,result.key,result.salt);
    return result.data;
  }
  return {init,save,unlock,restore,protect,encrypted:()=>!!key,binary};
})();
