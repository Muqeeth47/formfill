const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const ctx=vm.createContext({});
vm.runInContext(['fields.js','catalog.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n').split('const webMode')[0]+';globalThis.t={sameLabel,matchField,fitValue,labelKey,catalog}',ctx);
const {sameLabel,matchField,fitValue,catalog}=ctx.t;
for(const [a,b] of [['Aadhaar number','Aadhar No.'],['Aadhaar number','Aadhaar Card Number *'],['PAN number','PAN Card Number'],['PAN number','panNumber'],['PAN number','PANNumber'],['Phone','Mobile No.'],['Phone','Enter your 10-digit mobile number'],['Email','Enter your email'],['Email','E-mail ID'],['Email','applicant[email]'],['Legal name','Name of the applicant'],['Legal name','Name as per Aadhaar'],['Legal name','Full name'],['Father name',"Father's Name"],['Father name','Name of father'],['Date of birth','Date of Birth DD/MM/YYYY'],['Date of birth','dateOfBirth'],['First name','first_name'],['Percentage','Aggregate percentage'],['Class 10 percentage','10th Percentage'],['Class 12 percentage','HSC percentage'],['Passport number','passportNo'],['Notice period','Notice period (in days)'],['Photo','Passport size photograph'],['Resume','Upload your resume / CV'],['Address proof','Proof of address']])assert.ok(sameLabel(a,b),a+' <- '+b);
for(const [a,b] of [['Phone','Emergency contact phone'],['Email','Alternate email'],['Legal name','Father name'],['ID number','Applicant ID'],['ID number','ID type'],['City','Permanent city'],['PIN code','Enter PIN'],['Class 10 percentage','Class 12 percentage'],['Address line 1','Address line 2'],['Phone','WhatsApp number'],['Passport number','Passport issue date'],['Job ID','Student ID']])assert.ok(!sameLabel(a,b),a+' <- '+b);
// No two different answers in one profile may compete for the same label.
for(const group of catalog){const names=[...new Set(Object.values(group).flat())];
 for(const a of names)for(const b of names)if(a!==b&&sameLabel(a,b))assert.fail('Ambiguous: '+a+' / '+b);}
assert.equal(matchField('Phone',{label:"Father's mobile",key:'mobile',auto:'tel'}),0);
assert.equal(matchField('Phone',{label:'Reach you at',key:'mobile',auto:''}),1);
const text=format=>({type:'text',format});
assert.deepEqual(['','MM-DD-YYYY','DD MMM YYYY','DDMMYYYY','D/M/YY'].map(f=>fitValue('2001-07-04',text(f))),['04/07/2001','07-04-2001','04 Jul 2001','04072001','4/7/01']);
assert.equal(fitValue('4/7/2001',{type:'date'}),'2001-07-04');
assert.equal(fitValue('04/07/2001',text('MM/DD/YYYY')),'07/04/2001');assert.equal(fitValue('04/07/2001',text('')),'04/07/2001');
assert.equal(fitValue('Kurnool',text('')),'Kurnool');
console.log('Label matching and date checks passed.');
