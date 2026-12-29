// Event-driven only: a right-click entry and the timed vault lock.
const api=globalThis.browser||globalThis.chrome;
api.runtime.onInstalled.addListener(async()=>{
  await api.contextMenus.removeAll();
  api.contextMenus.create({
    id:'fill',title:'Fill this field with Dastavez',contexts:['editable'],documentUrlPatterns:['http://*/*','https://*/*']
  });
});
api.contextMenus.onClicked.addListener((info,tab)=>{
  if(info.menuItemId!=='fill'||!tab)return;
  // The popup must open within the click, so storing the target is not awaited first.
  const stored=api.storage.session.set({pick:{tabId:tab.id,frameId:info.frameId||0,at:Date.now()}});
  Promise.resolve(api.action.openPopup?.()??Promise.reject()).catch(async()=>{
    await stored;
    await api.action.setBadgeText({text:'1'}); // Opening the toolbar button continues with this field.
  });
});
api.alarms.onAlarm.addListener(async alarm=>{
  if(alarm.name!=='lock')return;
  const {unlocked}=await api.storage.session.get('unlocked');
  if(unlocked&&unlocked.until<=Date.now()+1000)await api.storage.session.remove('unlocked');
});
