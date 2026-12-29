'use strict';
// Home page only: race the form by hand, or drag a paper onto it.
{
  const box=$('race'),sheet=document.querySelector('.sheet'),go=$('raceGo');
  const plain=text=>text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
  const seconds=ms=>(ms/1000).toFixed(1)+' s';
  let race=null;
  function bar(who,ms){
    const row=box.querySelector('[data-who='+who+']');
    row.querySelector('i').style.width=Math.min(100,ms/Math.max(12000,race?.you||0,ms)*100)+'%';
    row.querySelector('output').textContent=seconds(ms);
  }
  function finish(text){
    if(race)cancelAnimationFrame(race.frame);
    race=null;
    $('fields').querySelectorAll('.trace').forEach(x=>x.remove());
    $('fields').querySelectorAll('input').forEach(x=>{x.readOnly=false;x.removeAttribute('aria-description');});
    $('fields').querySelectorAll('.wrong').forEach(x=>x.classList.remove('wrong'));
    sheet.classList.remove('racing');
    go.textContent='Race again';
    if(text)$('raceText').textContent=text;
  }
  function tick(){
    if(!race)return;
    if(!race.bot)bar('bot',performance.now()-race.go);
    else if(race.start){race.you=performance.now()-race.start;bar('you',race.you);bar('bot',race.bot);}
    race.frame=requestAnimationFrame(tick);
  }
  // Dastavez goes first, on the real form and files, to set the time to beat.
  async function begin(){
    choose(current);
    if(!profiles[current][2].some(Boolean)){$('raceText').textContent='Add some details to this form first, then race.';return;}
    const mine=race={go:performance.now(),bot:0,start:0,you:0,left:[]};
    go.textContent='Stop';
    bar('you',0);bar('bot',0);
    $('raceText').textContent='Dastavez goes first, files included. Watch its clock.';
    $('fields').querySelectorAll('input').forEach(x=>{x.readOnly=true;});
    tick();
    await start();
    if(race!==mine)return;
    if($('stamp').hidden){finish('Dastavez could not finish that one. Check the file, then race again.');return;}
    mine.bot=performance.now()-mine.go;
    bar('bot',mine.bot);
    $('raceText').textContent='Dastavez took '+seconds(mine.bot)+'. Your turn next…';
    await new Promise(done=>setTimeout(done,900));
    if(race===mine)yourTurn();
  }
  function yourTurn(){
    choose(current);
    const rows=[...$('fields').children];
    race.left=rows.map((row,i)=>({row,input:row.querySelector('input'),want:profiles[current][2][i]})).filter(x=>x.want);
    for(const x of race.left){
      const trace=document.createElement('span'),typed=document.createElement('i'),rest=document.createElement('span');
      trace.className='trace';trace.setAttribute('aria-hidden','true');trace.append(typed,rest);
      Object.assign(x,{trace,typed,rest});
      x.input.setAttribute('aria-description','Type: '+x.want);
      x.input.addEventListener('scroll',()=>{trace.scrollLeft=x.input.scrollLeft;});
      x.row.append(trace);guide(x);
    }
    sheet.classList.add('racing');
    $('raceText').textContent='Your turn. '+seconds(race.bot)+' to beat. Type the grey words; your clock starts with the first letter.';
    caption('Go on, type it all again.');
    race.left[0].input.focus();
  }
  // The grey words always carry on after what has been typed, so the two never overlap.
  // After a slip they show what should come next from the last correct letter.
  function guide(x){
    const value=x.input.value,mine=[...plain(value)],want=[...x.want];
    let at=0,right=0;
    while(at<want.length&&right<mine.length){
      const letter=plain(want[at]);
      if(letter&&letter!==mine[right])break;
      if(letter)right++;
      at++;
    }
    while(at<want.length&&!plain(want[at])&&/[^\p{L}\p{M}\p{N}]$/u.test(value))at++;
    x.done=plain(value)===plain(x.want);
    x.typed.textContent=value;
    x.rest.textContent=x.done?'':want.slice(at).join('');
    x.row.classList.toggle('right',x.done);
    x.row.classList.toggle('wrong',right<mine.length);
    x.trace.scrollLeft=x.input.scrollLeft;
  }
  function result(){
    const you=performance.now()-race.start,bot=race.bot,gap=you-bot;
    race.you=you;bar('you',you);bar('bot',bot);
    finish(Math.abs(gap)<100?'A dead heat, and Dastavez prepared the files as well.':gap>0?'You took '+seconds(you)+'. Dastavez was '+seconds(gap)+' faster, and it prepared the files.':'You won by '+seconds(-gap)+'! Dastavez prepared the files as well, though.');
    box.scrollIntoView({block:'nearest',behavior:reduced.matches?'auto':'smooth'});
  }
  $('fields').addEventListener('input',e=>{
    const item=race?.left.find(x=>x.input===e.target);
    if(!item||!e.isTrusted)return;
    race.start||=performance.now();
    guide(item);
    const next=race.left.find(x=>!x.done),done=race.left.filter(x=>x.done).length;
    caption(!next?'Phew.':item.row.classList.contains('wrong')?'A slip. Fix the red word to carry on.':done+' of '+race.left.length+' done');
    if(!next){item.input.blur();result();}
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
