const $=id=>document.getElementById(id);
const video=document.querySelector('video');
const canvas=document.createElement('canvas');
const ctx=canvas.getContext('2d',{willReadFrequently:true});
const clock=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',second:'2-digit',timeZone:'Asia/Kolkata'});
let password='',stream,timer,busy=false,opening=false,generation=0;
const valid=code=>/^[A-Z0-9]{6}$/.test(code);
async function request(action,code){
  const res=await fetch('/api/checkin',{
    method:'POST',headers:{'Content-Type':'application/json','X-Staff-Passcode':password},
    body:JSON.stringify({action,code}),signal:AbortSignal.timeout(21000)
  });
  const data=await res.json();
  if(res.status===401)lock();
  if(!res.ok)throw new Error(data.error || 'Request failed.');
  return data;
}
function stop(){
  generation++;
  clearTimeout(timer);
  stream?.getTracks().forEach(t=>t.stop());
  video.srcObject=null;
  stream=null;
  opening=false;
  $('camera').disabled=false;
  $('camera').textContent='Start camera';
  $('frame').hidden=$('tip').hidden=true;
  $('placeholder').hidden=false;
}
function lock(){
  stop();
  password='';
  $('login').reset();
  $('manual').reset();
  $('login').hidden=$('scanner').hidden=false;
  $('lock').hidden=$('desk').hidden=$('result').hidden=true;
  $('guest').textContent=$('details').textContent=$('message').textContent='';
}
$('lock').onclick=lock;
$('login').onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  busy=$('unlock').disabled=true;
  $('message').textContent='';
  password=$('pass').value.trim();
  try{
    const data=await request('unlock');
    if(data.status!=='ready')throw Error('Unexpected response.');
    $('login').reset();
    $('login').hidden=true;
    $('desk').hidden=$('lock').hidden=false;
  }catch(err){
    password='';
    $('message').textContent=err.name==='Error'?err.message:'Unable to connect. Try again.';
  }finally{busy=$('unlock').disabled=false;}
};
function show(state,icon,title,name,description){
  $('scanner').hidden=true;
  $('result').hidden=false;
  $('result').dataset.state=state;
  $('icon').textContent=icon;
  $('heading').textContent=title;
  $('guest').textContent=name;
  $('details').textContent=description;
  $('next').hidden=state==='loading';
}
async function scan(raw){
  if(busy || !password || !$('result').hidden)return;
  const code=raw.trim().toUpperCase();
  clearTimeout(timer);
  $('manual').reset();
  if(!valid(code))return show('invalid','×','Invalid QR code','','Use the event ticket QR code.');
  busy=$('lock').disabled=true;
  show('loading','…','Checking ticket','','Wait for confirmation.');
  try{
    const data=await request('scan',code);
    const time=data.time?clock.format(new Date(data.time))+' IST':'Time unavailable';
    if(data.status==='admitted')show('admitted','✓','Checked in',data.name,time);
    else if(data.status==='duplicate')show('duplicate','!','Already checked in',data.name,'Original check-in · '+time);
    else if(data.status==='invalid')show('invalid','×','Ticket not found',code,'Check the code or ask the registration desk.');
    else throw Error('Unexpected response.');
  }catch(err){
    if(!password)$('message').textContent='Sign in again.';
    else show('error','!','Check-in unconfirmed',code,'Check your connection and scan this same ticket again before admitting the guest.');
  }finally{busy=$('lock').disabled=false;}
}
function decode(){
  if(!stream || busy || !$('result').hidden)return;
  if(video.readyState>=2 && video.videoWidth && video.clientWidth){
    const scale=Math.max(video.clientWidth/video.videoWidth,video.clientHeight/video.videoHeight);
    const size=Math.min(video.clientWidth,video.clientHeight)/scale;
    const n=Math.min(640,Math.floor(size));
    if(n>0){
      if(canvas.width!==n)canvas.width=canvas.height=n;
      ctx.drawImage(video,(video.videoWidth-size)/2,(video.videoHeight-size)/2,size,size,0,0,n,n);
      const hit=jsQR(ctx.getImageData(0,0,n,n).data,n,n,{inversionAttempts:'dontInvert'});
      if(hit)return scan(hit.data);
    }
  }
  timer=setTimeout(decode,160);
}
$('camera').onclick=async()=>{
  if(stream)return stop();
  if(opening || busy)return;
  const id=++generation;
  opening=$('camera').disabled=true;
  $('cameraHint').textContent='Waiting for camera permission…';
  try{
    const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{
      facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}
    }});
    if(id!==generation){media.getTracks().forEach(t=>t.stop());return;}
    stream=media;
    video.srcObject=media;
    await video.play();
    if(id!==generation)return;
    opening=$('camera').disabled=false;
    $('camera').textContent='Stop camera';
    $('placeholder').hidden=true;
    $('frame').hidden=$('tip').hidden=false;
    if($('result').hidden)decode();
  }catch{
    if(id!==generation)return;
    stop();
    $('cameraHint').textContent='Allow camera access on HTTPS or localhost, or enter the ticket code below.';
  }
};
$('next').onclick=()=>{
  if(busy)return;
  $('result').hidden=true;
  $('scanner').hidden=false;
  $('guest').textContent=$('details').textContent='';
  if(stream)timer=setTimeout(decode,600);
  else $('code').focus();
};
$('manual').onsubmit=e=>{e.preventDefault();scan($('code').value);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',lock);
