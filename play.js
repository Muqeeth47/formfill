'use strict';
// Home page only: race the form by hand, or drag a paper onto it.
{
  const box=$('race'),sheet=document.querySelector('.sheet'),go=$('raceGo');
  const plain=text=>text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
  const seconds=ms=>(ms/1000).toFixed(1)+' s';
  let race=null;
  function bar(who,ms,scale){
    const row=box.querySelector('[data-who='+who+']');
    row.querySelector('i').style.width=Math.min(100,ms/scale*100)+'%';
    row.querySelector('output').textContent=ms?seconds(ms):'–';
  }
  function finish(text,label='Race again'){
    if(race)cancelAnimationFrame(race.frame);
    race=null;
    $('fields').querySelectorAll('.trace').forEach(x=>x.remove());
    sheet.classList.remove('racing');
    go.textContent=label;
    if(text)$('raceText').textContent=text;
  }
  function tick(){
    if(!race)return;
    if(race.start){
      const now=race.you||performance.now()-race.start,bot=race.bot?performance.now()-race.bot:0;
      const scale=Math.max(12000,now,bot);
      bar('you',now,scale);bar('bot',bot,scale);
    }
    race.frame=requestAnimationFrame(tick);
  }
  function begin(){
    choose(current);
    const values=profiles[current][2],rows=[...$('fields').children];
    const left=rows.map((row,i)=>({row,input:row.querySelector('input'),want:values[i]})).filter(x=>x.want);
    if(!left.length){$('raceText').textContent='Add some details to this form first, then race.';return;}
    for(const {row,want} of left){
      const trace=document.createElement('span');
      trace.className='trace';trace.textContent=want;trace.setAttribute('aria-hidden','true');
      row.append(trace);
    }
    race={left,start:0,you:0,bot:0};
    for(const x of left)x.input.setAttribute('aria-description','Type: '+x.want);
    sheet.classList.add('racing');
    go.textContent='Stop';
    bar('you',0,1);bar('bot',0,1);
    $('raceText').textContent='Trace the grey answers on the form. The clock starts with your first letter.';
    caption('Go on, type it all again.');
    left[0].input.focus();
    tick();
  }
  async function hand(you){
    const mine=race;
    mine.you=you;
    $('raceText').textContent='You took '+seconds(you)+'. Now Dastavez, with the files too.';
    await new Promise(done=>setTimeout(done,700));
    if(race!==mine)return;
    choose(current);
    mine.bot=performance.now();
    await start();
    if(race!==mine)return;
    const bot=performance.now()-mine.bot;
    if($('stamp').hidden){finish('Dastavez could not finish that one. Check the file, then race again.');return;}
    const scale=Math.max(12000,you,bot);
    bar('you',you,scale);bar('bot',bot,scale);
    const gap=you-bot;
    finish(Math.abs(gap)<100?'A dead heat, and Dastavez prepared the files as well.':gap>0?'Dastavez was '+seconds(gap)+' faster, and it prepared the files.':'You won by '+seconds(-gap)+'! Dastavez prepared the files as well, though.');
  }
  $('fields').addEventListener('input',e=>{
    if(!race||race.you||!e.isTrusted)return;
    race.start||=performance.now();
    const item=race.left.find(x=>x.input===e.target);
    if(!item)return;
    item.done=plain(item.input.value)===plain(item.want);
    item.row.classList.toggle('right',item.done);
    const next=race.left.find(x=>!x.done);
    caption(next?race.left.filter(x=>x.done).length+' of '+race.left.length+' done':'Phew.');
    if(!next){item.input.blur();hand(performance.now()-race.start);}
    else if(item.done)next.input.focus();
  });
  $('fields').addEventListener('keydown',e=>{
    if(!race||e.key!=='Enter')return;
    e.preventDefault();race.left.find(x=>!x.done&&x.input!==e.target)?.input.focus();
  });
  go.onclick=()=>race?(finish('Stopped. Start again whenever you like.'),choose(current)):begin();
  // Any other control on the desk ends the race.
  for(const el of [...tabs,$('fill'),$('reset'),$('edit'),$('open'),$('requirement')])el.addEventListener('click',()=>{if(race)finish('Race stopped. Start again whenever you like.');});

  // Drag a paper from the folder and drop it on the form.
  const tilt=5*Math.PI/180,folder=document.querySelector('.folder');
  for(const [selector,name] of [['.photo','Photo'],['.signature','Signature'],['.resume','Resume']]){
    const paper=document.querySelector(selector);
    let from=null,moved=false;
    const over=e=>{const r=sheet.getBoundingClientRect();return e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom;};
    const drop=()=>{from=null;paper.style.translate='';paper.classList.remove('held');folder.classList.remove('lifting');sheet.classList.remove('target');};
    paper.addEventListener('dragstart',e=>e.preventDefault());
    paper.addEventListener('pointerdown',e=>{if(e.button)return;from=[e.clientX,e.clientY];moved=false;paper.setPointerCapture(e.pointerId);});
    paper.addEventListener('pointermove',e=>{
      if(!from)return;
      const x=e.clientX-from[0],y=e.clientY-from[1];
      if(!moved){if(Math.hypot(x,y)<6)return;moved=true;paper.classList.add('held');folder.classList.add('lifting');}
      // The folder is tilted, so turn the movement back to match the pointer.
      paper.style.translate=(x*Math.cos(tilt)-y*Math.sin(tilt))+'px '+(x*Math.sin(tilt)+y*Math.cos(tilt))+'px';
      sheet.classList.toggle('target',over(e));
    });
    paper.addEventListener('pointerup',e=>{
      const hit=from&&moved&&over(e);
      drop();
      if(!hit)return;
      if(race)finish('Race stopped. Start again whenever you like.');
      const index=profiles.findIndex(profile=>profile[4].includes(name));
      choose(index<0?current:index);
      start();
    });
    paper.addEventListener('pointercancel',drop);
    paper.addEventListener('click',e=>{if(moved){e.stopImmediatePropagation();e.preventDefault();moved=false;}},true);
  }
}
