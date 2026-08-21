const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const avatar=n=>`https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(n)}`;
let peer=null, hostId=null, meId=null, name="", room="", isHost=false;
let stream=new MediaStream(), screen=null, muted=false, camOn=false, deaf=false;
const peers=new Map(), users=new Map(), calls=new Map();

function toast(t){$("toast").textContent=t;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2200)}
function setVisible(id,v){$(id).classList.toggle("hidden",!v)}
function makeRoomId(){return "ods-"+crypto.randomUUID().replaceAll("-","").slice(0,18)}
function inviteURL(){return `${location.origin}${location.pathname}?host=${encodeURIComponent(hostId)}&room=${encodeURIComponent(room)}`}
function addUser(id,n){users.set(id,{id,name:n});renderUsers()}
function removeUser(id){users.delete(id);document.getElementById("v-"+id)?.remove();renderUsers()}
function renderUsers(){
  const all=[{id:"me",name,avatar:avatar(name)},...users.values()];
  $("count").textContent=all.length;
  $("memberList").innerHTML=all.map(u=>`<div class="member"><img src="${u.avatar||avatar(u.name)}"><div><b>${esc(u.name)}</b><small>● online</small></div></div>`).join("");
  $("voiceUsers").innerHTML=users.size?`<div class="voice-users">${[...users.values()].map(u=>`<div>🔊 ${esc(u.name)}</div>`).join("")}</div>`:"";
}
function addVideo(id,n,s,screen=false){
  let el=document.getElementById("v-"+id);
  if(!el){el=document.createElement("div");el.id="v-"+id;el.className="video-card"+(screen?" shared":"");el.innerHTML=`<video autoplay playsinline></video><label>${esc(n)}</label>${screen?'<b>🖥️ TELA</b>':""}`;$("videos").appendChild(el)}
  el.querySelector("video").srcObject=s;$("empty").classList.add("hidden");
}
function removeVideo(id){document.getElementById("v-"+id)?.remove()}

function wireConnection(c,remoteId,remoteName){
  c.on("open",()=>{
    peers.set(remoteId,c);
    c.send({type:"hello",id:meId,name});
    c.on("data",d=>handleData(d,remoteId));
    c.on("close",()=>{peers.delete(remoteId);removeUser(remoteId);removeVideo(remoteId);calls.get(remoteId)?.close();calls.delete(remoteId)});
    addUser(remoteId,remoteName||"Convidado");
  });
  c.on("error",()=>{});
}
function handleData(d,from){
  if(!d)return;
  if(d.type==="hello"){addUser(from,d.name);sendTo(from,{type:"hello",id:meId,name});}
  if(d.type==="chat")appendMessage(d.name,d.text,d.time);
  if(d.type==="join-list"&&d.users) d.users.forEach(u=>{if(u.id!==meId){addUser(u.id,u.name);connectTo(u.id,u.name)}});
  if(d.type==="announce") broadcast(d,from);
  if(d.type==="screen") toast(d.name+(d.on?" começou a compartilhar a tela":" parou de compartilhar a tela"));
}
function sendTo(id,d){const c=peers.get(id);if(c?.open)c.send(d)}
function broadcast(d,except=null){peers.forEach((c,id)=>{if(id!==except&&c.open)try{c.send(d)}catch{}})}

function connectTo(id,n){
  if(id===meId||peers.has(id))return;
  const c=peer.connect(id,{reliable:true,metadata:{name}});
  wireConnection(c,id,n);
  setTimeout(()=>callUser(id,n),700);
}
function callUser(id,n){
  if(calls.has(id)||id===meId)return;
  const call=peer.call(id,stream,{metadata:{name}});
  calls.set(id,call);
  call.on("stream",s=>addVideo(id,n,s));
  call.on("close",()=>{calls.delete(id);removeVideo(id)});
  call.on("error",()=>{});
}
function setupPeer(){
  peer=new Peer(isHost?hostId:undefined,{host:"0.peerjs.com",port:443,path:"/",secure:true,debug:0,
    config:{iceServers:[{urls:"stun:stun.l.google.com:19302"}]}});

  peer.on("open",id=>{
    meId=id;
    if(isHost)hostId=id;
    renderUsers();
    $("statusText").textContent=isHost?"Você é o anfitrião • compartilhe o convite":"P2P • conectado";
    toast(isHost?"Sala criada!":"Conectado à sala!");
    if(!isHost){
      const c=peer.connect(hostId,{reliable:true,metadata:{name}});
      wireConnection(c,hostId,"Anfitrião");
      setTimeout(()=>callUser(hostId,"Anfitrião"),800);
    }
  });

  peer.on("connection",c=>{
    wireConnection(c,c.peer,c.metadata?.name||"Convidado");
    c.on("open",()=>{
      if(isHost){
        c.send({type:"join-list",users:[{id:meId,name},...users.values()].filter(u=>u.id!==c.peer)});
        broadcast({type:"announce",user:{id:c.peer,name:c.metadata?.name||"Convidado"}},c.peer);
      }
    });
  });

  peer.on("call",call=>{
    const n=call.metadata?.name||"Convidado";
    call.answer(stream);
    calls.set(call.peer,call);
    call.on("stream",s=>addVideo(call.peer,n,s));
    call.on("close",()=>{calls.delete(call.peer);removeVideo(call.peer)});
    addUser(call.peer,n);
  });

  peer.on("error",e=>{
    console.error(e);
    if(e.type==="unavailable-id")toast("Sala ocupada ou host desconectado.");
    else if(e.type==="peer-unavailable")toast("O host não está online.");
    else toast("Erro de conexão: "+e.type);
  });
  peer.on("disconnected",()=>{$("statusText").textContent="Sinalização desconectada";toast("Conexão de sinalização caiu")});
}

async function start(hostMode){
  name=$("username").value.trim()||"Convidado";
  room=$("roomName").value.trim()||"Sala da galera";
  isHost=hostMode;
  if(!isHost)hostId=$("hostId").value.trim();
  if(!hostId && !isHost){toast("Informe o ID do host");return}
  if(isHost)hostId=makeRoomId();
  try{stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false})}
  catch{stream=new MediaStream();toast("Sem microfone: você ainda pode usar chat/tela")}
  $("login").classList.add("hidden");$("app").classList.remove("hidden");
  $("meName").textContent=name;$("meAvatar").src=avatar(name);
  $("voiceName").textContent=room;$("topRoom").textContent=room;$("serverName").textContent=room;
  renderUsers();setupPeer();
}
$("create").onclick=()=>start(true);
$("join").onclick=()=>setVisible("joinBox",true);
$("joinHost").onclick=()=>{let x=$("hostId").value.trim();try{if(x.includes("?host=")){const u=new URL(x);$("hostId").value=u.searchParams.get("host")||x;$("roomName").value=u.searchParams.get("room")||$("roomName").value}}catch{}start(false)};

$("mic").onclick=$("miniMute").onclick=()=>{
  muted=!muted;stream.getAudioTracks().forEach(t=>t.enabled=!muted);$("mic").textContent=muted?"🔇":"🎙";broadcast({type:"mute",name,muted});
};
$("cam").onclick=async()=>{
  if(!camOn){
    try{
      const s=await navigator.mediaDevices.getUserMedia({video:true});const t=s.getVideoTracks()[0];stream.addTrack(t);camOn=true;
      calls.forEach(c=>{const pc=c.peerConnection;const sender=pc?.getSenders?.().find(x=>x.track?.kind==="video");if(sender)sender.replaceTrack(t)});
      toast("Câmera ligada");
    }catch{toast("Câmera bloqueada")}
  }else{
    stream.getVideoTracks().forEach(t=>{t.stop();stream.removeTrack(t)});camOn=false;toast("Câmera desligada");
  }
};
$("share").onclick=async()=>{
  if(screen){stopScreen();return}
  try{
    screen=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});
    const t=screen.getVideoTracks()[0];
    addVideo("local-screen",name,screen,true);
    calls.forEach(c=>{const sender=c.peerConnection?.getSenders?.().find(x=>x.track?.kind==="video");if(sender)sender.replaceTrack(t)});
    broadcast({type:"screen",name,on:true});
    t.onended=stopScreen;toast("Você está compartilhando a tela");
  }catch{toast("Compartilhamento cancelado")}
};
function stopScreen(){
  if(!screen)return;screen.getTracks().forEach(t=>t.stop());screen=null;removeVideo("local-screen");
  const cam=stream.getVideoTracks()[0];calls.forEach(c=>{const sender=c.peerConnection?.getSenders?.().find(x=>x.track?.kind==="video");if(sender)sender.replaceTrack(cam||null)});
  broadcast({type:"screen",name,on:false});
}
$("deafen").onclick=()=>{
  deaf=!deaf;document.querySelectorAll(".video-card video").forEach(v=>v.muted=deaf);$("deafen").textContent=deaf?"🔇":"🎧";
};
$("chatForm").onsubmit=e=>{
  e.preventDefault();const input=$("chatInput"),text=input.value.trim();if(!text)return;
  const time=new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  appendMessage(name,text,time);broadcast({type:"chat",name,text,time});input.value="";
};
function appendMessage(n,text,time){const el=document.createElement("div");el.className="message";el.innerHTML=`<img src="${avatar(n)}"><div><b>${esc(n)}</b><small>${time||""}</small><p>${esc(text)}</p></div>`;$("chat").appendChild(el);$("chat").scrollTop=$("chat").scrollHeight}
async function copyInvite(){const url=inviteURL();try{await navigator.clipboard.writeText(url);toast("Convite copiado!")}catch{prompt("Copie o convite:",url)}}
$("invite").onclick=$("inviteBig").onclick=$("inviteBottom").onclick=copyInvite;
$("toggleMembers").onclick=()=>{$("members").classList.toggle("hide-mobile")};
$("gear").onclick=$("miniSettings").onclick=()=>toast("Configurações prontas para expansão");
$("search").onclick=()=>toast("Pesquisa local: use Ctrl+F");
$("plus").onclick=()=>{$("chatInput").value+=" 😎";$("chatInput").focus()};
$("leave").onclick=()=>{stopScreen();calls.forEach(c=>c.close());peers.forEach(c=>c.close());peer?.destroy();location.href=location.pathname};
const q=new URLSearchParams(location.search);
if(q.get("host")){$("hostId").value=q.get("host");$("roomName").value=q.get("room")||"Sala da galera";setVisible("joinBox",true)}
