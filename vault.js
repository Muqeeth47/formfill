// One atomic revision covers profiles, files and learned field assignments.
// The unlocked key lives in this popup and, for a chosen time, in browser session memory.
// It is never written to disk.
const Vault=(()=>{
  const enc=new TextEncoder(), dec=new TextDecoder();
  const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
  const b64=data=>{
    const u=new Uint8Array(data),pieces=[];
    for(let i=0;i<u.length;i+=24576) pieces.push(btoa(String.fromCharCode(...u.subarray(i,i+24576))));
    return pieces.join('');
  };
  const binary=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const empty=()=>({version:1,profiles:[[],[],[],[]],shared:[],docs:[],matches:{},active:4});
  let db,revision=0,key=null,salt=null;
  async function derive(pass,s){
    const base=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:binary(s),iterations:600000,hash:'SHA-256'},base,
      {name:'AES-GCM',length:256},true,['encrypt','decrypt']);
  }
  async function seal(data,k,s){
    const iv=bytes(12);
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,enc.encode(JSON.stringify(data)));
    return {format:'dastavez-1',salt:s,iv:b64(iv),cipher:b64(cipher)};
  }
  // Each person has their own answers, files and field choices. The first person sits at the top
  // level, where earlier builds expect the only one. The rest are in people.
  const personal=['profiles','shared','docs','matches','active'];
  const pick=from=>Object.fromEntries(personal.map(key=>[key,from[key]]));
  function settle(vault){
    if(vault.main){
      vault.people=vault.people.map(p=>p.id===vault.who?{...p,...pick(vault)}:p);
      Object.assign(vault,vault.main);delete vault.main;
    }
    return vault;
  }
  // Puts one person's records at the top level, where the rest of the app works on them.
  function focus(vault,id){
    settle(vault);
    const person=(vault.people||[]).find(p=>p.id===id);
    if(person){vault.main=pick(vault);Object.assign(vault,structuredClone(pick(person)));}
    vault.who=person?id:'me';
    return vault;
  }
  function validate(data){
    check(data);
    const ids=new Set(['me']);
    if(data.people!==undefined&&(!Array.isArray(data.people)||!data.people.every(p=>{
      if(typeof p?.id!=='string'||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||!Array.isArray(p.shared))return false;
      ids.add(p.id);check({...p,version:1});return true;
    })))throw Error('Invalid backup format.');
    if(data.myName!==undefined&&typeof data.myName!=='string')throw Error('Invalid backup format.');
    return upgradeVault(data);
  }
  function check(data){
    const str=v=>typeof v==='string';
    if(data?.version!==1||!Array.isArray(data.profiles)||data.profiles.length!==4||
       !data.profiles.every(p=>Array.isArray(p)&&p.every(row=>Array.isArray(row)&&row.length===2&&row.every(str)))||
       ![0,1,2,3,4].includes(data.active)||!data.matches||typeof data.matches!=='object'||Array.isArray(data.matches)||
       (data.shared!==undefined&&!(Array.isArray(data.shared)&&data.shared.every(row=>Array.isArray(row)&&row.length===2&&row.every(str))))||
       !Object.values(data.matches).every(str)||!Array.isArray(data.docs)||
       !data.docs.every(d=>d&&['Photo','Signature','Resume','ID','Transcript','Certificate','Address proof','Cover letter','Other'].includes(d.kind)&&
       str(d.id)&&str(d.name)&&str(d.data)&&['image/jpeg','image/png','image/webp','application/pdf'].includes(d.type))){
      throw Error('Invalid backup format.');
    }
  }
  // Everything (4) is saved beside the old profile number, so earlier builds can still open the vault.
  const pack=data=>{const v=settle({...data});return {...v,active:v.active===4?0:v.active,all:v.active===4};};
  function load(data){
    const vault=validate(data);
    if(vault.all!==false)vault.active=4;
    return focus(vault,vault.who);
  }
  async function open(box,pass){
    if(box?.format!=='dastavez-1') throw Error('Choose an encrypted Dastavez backup.');
    try{
      const k=await derive(pass,box.salt);
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:binary(box.iv)},k,binary(box.cipher));
      return {data:load(JSON.parse(dec.decode(plain))),key:k,salt:box.salt};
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
    return load(record?.plain||empty());
  }
  async function current(){
    return new Promise((resolve,reject)=>{
      const req=db.transaction('local').objectStore('local').get('desk');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
  }
  async function resume(raw){
    const record=await current(),box=record.box;
    const k=await crypto.subtle.importKey('raw',binary(raw),'AES-GCM',true,['encrypt','decrypt']);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:binary(box.iv)},k,binary(box.cipher));
    const result=load(JSON.parse(dec.decode(plain)));
    revision=record.revision;key=k;salt=box.salt;
    return result;
  }
  // Picks up a save made by another open view. Null means a different passphrase is needed.
  async function reload(){
    const record=await current(),box=record?.box;
    let result=record?.plain||empty();
    if(box){
      if(!key||box.salt!==salt)return null;
      result=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:binary(box.iv)},key,binary(box.cipher))));
    }
    result=load(result);revision=record?.revision||0;
    return result;
  }
  const rawKey=async()=>b64(await crypto.subtle.exportKey('raw',key));
  // Drafts of an encrypted vault are sealed with the same key.
  const sealDraft=async draft=>key?seal(draft,key,salt):{plain:draft};
  async function openDraft(box){
    if(box.plain)return box.plain;
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:binary(box.iv)},key,binary(box.cipher))));
  }
  async function unlock(pass){
    const record=await current();
    const result=await open(record.box,pass);
    revision=record.revision; key=result.key;salt=result.salt;
    return result.data;
  }
  async function save(data,k=key,s=salt){
    validate(data);
    const expected=revision;
    const record=k?{box:await seal(pack(data),k,s)}:{plain:pack(data)};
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
      tx.onabort=()=>reject(Object.assign(Error(stale?'Vault changed. Reopen it before editing.':'Save failed. Check available disk space.'),{stale}));
    });
    revision=record.revision;key=k;salt=s;
  }
  async function protect(data,pass,exportOnly){
    if(pass.length<12) throw Error('Use at least 12 characters.');
    const s=b64(bytes(16)),k=await derive(pass,s);
    if(exportOnly) return JSON.stringify(await seal(pack(data),k,s));
    await save(data,k,s);
  }
  async function restore(text,pass){
    const result=await open(JSON.parse(text),pass);
    if(!confirm('Replace your local files, details and field choices with this backup? It will use the backup passphrase.')) return;
    await save(result.data,result.key,result.salt);
    return result.data;
  }
  return {focus,init,save,unlock,resume,reload,rawKey,sealDraft,openDraft,restore,protect,encrypted:()=>!!key,binary};
})();
