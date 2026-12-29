// Event-driven only: the movable window, a right-click entry and the timed vault lock.
const api=globalThis.browser||globalThis.chrome;
api.runtime.onInstalled.addListener(async()=>{
  await api.contextMenus.removeAll();
  api.contextMenus.create({
    id:'fill',title:'Fill this field with Dastavez',contexts:['editable'],documentUrlPatterns:['http://*/*','https://*/*']
  });
});
api.contextMenus.onClicked.addListener((info,tab)=>{
  if(info.menuItemId!=='fill'||!tab)return;
  api.storage.session.set({pick:{tabId:tab.id,frameId:info.frameId||0,at:Date.now()}}).then(()=>openFor(tab));
});
// A toolbar popup cannot be moved, so each form gets a small window with its own title bar.
api.action.onClicked.addListener(tab=>openFor(tab));
const opening=new Map();
function openFor(tab){
  // A double click must not open two windows.
  if(!opening.has(tab.id))opening.set(tab.id,openView(tab).finally(()=>opening.delete(tab.id)));
  return opening.get(tab.id);
}
async function openView(tab){
  const page=api.runtime.getURL('popup.html');
  const view=(await api.tabs.query({})).find(t=>{
    try{const url=new URL(t.url||t.pendingUrl);return url.origin+url.pathname===page&&url.searchParams.get('tab')===String(tab.id);}catch{return false;}
  });
  if(view){
    await api.tabs.update(view.id,{active:true});
    await api.windows.update(view.windowId,{focused:true});
    await api.runtime.sendMessage({open:tab.id}).catch(()=>{});
    return;
  }
  const url=page+'?tab='+tab.id;
  try{
    const parent=await api.windows.get(tab.windowId),width=460,height=Math.min(720,Math.max(480,(parent.height||800)-110));
    const spot={left:Math.max(0,(parent.left||0)+(parent.width||1200)-width-28),top:Math.max(0,(parent.top||0)+84)};
    // Chrome refuses positions that are mostly off screen.
    const made=await api.windows.create({url,type:'popup',width,height,...spot}).catch(()=>api.windows.create({url,type:'popup',width,height}));
    // Some browsers open at the last used or maximized size instead.
    if(made?.width>width+60)await api.windows.update(made.id,{state:'normal',width,height}).catch(()=>{});
  }catch{
    await api.tabs.create({url,index:tab.index+1});
  }
}
api.alarms.onAlarm.addListener(async alarm=>{
  if(alarm.name!=='lock')return;
  const {unlocked}=await api.storage.session.get('unlocked');
  if(unlocked&&unlocked.until<=Date.now()+1000)await api.storage.session.remove('unlocked');
});
