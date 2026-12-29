// Upgrade rules for vaults saved before shared basics. No browser needed.
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const ctx=vm.createContext({});
vm.runInContext(['fields.js','catalog.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n').split('const webMode')[0]+';globalThis.t={upgradeVault,answersFor,setAnswer,answerName,dateToISO,datePreset}',ctx);
const {upgradeVault,answersFor,setAnswer,answerName,dateToISO}=ctx.t;
const plain=x=>JSON.parse(JSON.stringify(x));
const vault=(...profiles)=>({version:1,profiles,docs:[],matches:{},active:0});
const values=(v,i)=>Object.fromEntries(answersFor(v,i).map(a=>[a.name,a.value]));
const old=vault(
 [['Legal name','Asha Rao'],['Email','home@example.org'],['Phone','999'],['Date of birth','04/07/2001'],['ID number','X1'],['Father name','Ravi']],
 [['Full name','Asha Rao'],['Email','work@example.org'],['Phone',' 999 '],['LinkedIn','in/asha']],
 [['Full name','Asha Rao'],['Course','BSc'],['email','lower@example.org']],
 [['Phone','999'],['Membership','M1'],['City','']]);
const before=plain(old).profiles.map(rows=>rows.filter(r=>r[1]));
const v=upgradeVault(plain(old));
assert.deepEqual(plain(v.shared),[['Full name','Asha Rao'],['Date of birth','04/07/2001'],['Phone','999']]);
// Nothing any profile could use before is lost or changed.
before.forEach((rows,i)=>rows.forEach(([name,value])=>{const now=values(v,i);assert.equal((now[name]??(i===3&&name==='Phone'?now.Phone:undefined))?.trim(),value.trim(),i+' '+name);}));
// Disagreeing emails stay separate, and are not guessed for profiles without one.
assert.equal(values(v,0).Email,'home@example.org');assert.equal(values(v,1).Email,'work@example.org');assert.equal(values(v,2).Email,undefined);
assert.equal(values(v,0)['Legal name'],'Asha Rao');assert.equal(values(v,1)['Full name'],'Asha Rao');
assert.deepEqual(plain(upgradeVault(plain(v))),plain(v));
const differ=upgradeVault(vault([['Legal name','Asha Rao']],[['Full name','Asha R']],[],[]));
assert.deepEqual(plain(differ.shared),[]);assert.equal(values(differ,0)['Legal name'],'Asha Rao');
const none=upgradeVault(vault([],[],[],[]));assert.deepEqual(plain(none.shared),[]);
// Remembering respects a profile's own value.
setAnswer(v,1,'Email','new@example.org');assert.equal(values(v,0).Email,'home@example.org');assert.equal(values(v,1).Email,'new@example.org');
setAnswer(v,0,'Legal name','Asha K Rao');assert.equal(values(v,2)['Full name'],'Asha K Rao');
assert.equal(answerName({label:'Aadhar No.*',key:'',auto:''},v,0),'Aadhaar number');
assert.equal(answerName({label:'Blood group *',key:'bg',auto:''},v,0),'Blood group');
assert.deepEqual([['04/07/2001'],['04/07/2001','MM/DD/YYYY'],['4 Jul 2001'],['2001-07-04'],['04072001'],['31/02/2001'],['4/7/01'],['soon']].map(a=>dateToISO(...a)),['2001-07-04','2001-04-07','2001-07-04','2001-07-04','2001-07-04','','','']);
console.log('Shared basics upgrade rules passed.');
