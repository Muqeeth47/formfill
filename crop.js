'use strict';
// The preview shows exactly what will be saved. Nothing leaves this page.
function askCrop(file,{ratio=null,save=false}={}){
  return new Promise((resolve,reject)=>{
    const box=$('cropper'),stage=$('cropStage'),zoom=$('cropZoom'),shape=$('cropShape');
    let image,x,y,answer=null,drag=null;
    function area(){
      const wanted=ratio||Number(shape.value)||image.width/image.height;
      const width=Math.min(image.width,image.height*wanted)/zoom.value;
      return {width,height:width/wanted};
    }
    function draw(){
      const {width,height}=area();
      x=Math.min(Math.max(x,width/2),image.width-width/2);
      y=Math.min(Math.max(y,height/2),image.height-height/2);
      const scale=Math.min(320/width,250/height);
      stage.width=Math.max(1,Math.round(width*scale));stage.height=Math.max(1,Math.round(height*scale));
      const ctx=stage.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(image,x-width/2,y-height/2,width,height,0,0,stage.width,stage.height);
      $('cropSize').textContent=Math.round(width)+' × '+Math.round(height)+' px';
    }
    function move(dx,dy){
      const step=area().width/stage.clientWidth;
      x-=dx*step;y-=dy*step;draw();
    }
    function scaleBy(amount){zoom.value=Number(zoom.value)+amount;draw();}
    async function finish(replace){
      const {width,height}=area();
      const ctx=canvas(Math.max(1,Math.round(width)),Math.max(1,Math.round(height)));
      ctx.drawImage(image,x-width/2,y-height/2,width,height,0,0,ctx.canvas.width,ctx.canvas.height);
      const png=file.type==='image/png';
      const name=file.name.replace(/\.[^.]+$/,'')+(replace?'':'-cropped')+(png?'.png':'.jpg');
      const blob=await new Promise(done=>ctx.canvas.toBlob(done,png?'image/png':'image/jpeg',.95));
      if(!blob)throw Error('Could not crop this image.');
      answer={file:new File([blob],name,{type:blob.type}),replace};
      box.close();
    }
    stage.onpointerdown=e=>{drag=[e.clientX,e.clientY];stage.setPointerCapture(e.pointerId);};
    stage.onpointermove=e=>{
      if(!drag)return;
      move(e.clientX-drag[0],e.clientY-drag[1]);drag=[e.clientX,e.clientY];
    };
    stage.onpointerup=stage.onpointercancel=()=>drag=null;
    stage.onwheel=e=>{e.preventDefault();scaleBy(e.deltaY<0?.1:-.1);};
    stage.onkeydown=e=>{
      const way={ArrowLeft:[10,0],ArrowRight:[-10,0],ArrowUp:[0,10],ArrowDown:[0,-10]}[e.key];
      if(way)move(...way);
      else if(e.key==='+'||e.key==='=')scaleBy(.1);
      else if(e.key==='-')scaleBy(-.1);
      else return;
      e.preventDefault();
    };
    zoom.oninput=shape.onchange=draw;
    $('cropRotate').onclick=()=>{
      const ctx=canvas(image.height,image.width);
      ctx.translate(image.height,0);ctx.rotate(Math.PI/2);ctx.drawImage(image,0,0);
      [x,y]=[image.height-y,x];
      image=ctx.canvas;draw();
    };
    $('cropForm').onsubmit=safe(()=>finish(false));
    $('cropReplace').onclick=safe(()=>finish(true));
    $('cropCancel').onclick=()=>box.close();
    box.onclose=()=>{image=null;stage.width=stage.height=1;resolve(answer);};
    createImageBitmap(file).then(bitmap=>{
      const ctx=canvas(bitmap.width,bitmap.height);
      ctx.drawImage(bitmap,0,0);bitmap.close();
      image=ctx.canvas;x=image.width/2;y=image.height/2;
      zoom.value=1;shape.value='0';
      shape.parentElement.hidden=!!ratio;
      $('cropReplace').hidden=!save;
      $('cropDone').textContent=save?'Save as copy':'Use this crop';
      draw();box.showModal();stage.focus();
    }).catch(()=>reject(Error('Could not open this image.')));
  });
}
