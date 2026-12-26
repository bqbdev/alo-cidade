import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, onSnapshot, query, orderBy, where, limit, addDoc, serverTimestamp, runTransaction, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyA4QVjUBoVeE0BinZPreqqjVfNMD_Efxjk",
  authDomain: "alo-cidade.firebaseapp.com",
  projectId: "alo-cidade",
  storageBucket: "alo-cidade.firebasestorage.app",
  messagingSenderId: "848285607184",
  appId: "1:848285607184:web:7013112dfee0311ba5b195"
};
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $=id=>document.getElementById(id);
const categories=[
 ["buracos","🕳️","Buracos nas ruas"],["agua","💧","Falta de água"],["energia","⚡","Falta de energia"],
 ["internet","🌐","Falta de internet"],["transito","🚗","Trânsito"],["alagamento","🌧️","Alagamentos"],
 ["iluminacao","💡","Iluminação pública"],["pets","🐕","Animais perdidos"],["interdicao","🚧","Interdições"],
 ["descarte","🗑️","Descarte irregular"],["vazamento","🚰","Vazamentos de água"],["outros","📢","Outros alertas"]
];
const states="AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
const cat=id=>categories.find(c=>c[0]===id)||categories.at(-1);
const slug=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const cityKey=(city,state)=>state.toLowerCase()+"-"+slug(city);
const params=new URLSearchParams(location.search);
let city="Mogi Guaçu",state="SP",user=null,isAdmin=false,selected="all",items=[],unsubscribe=null,map=null,layer=null,gps=null,photo="",photoBusy=false,photoGeneration=0,toastTimer,installPrompt=null,sharedId=params.get("ocorrencia"),loadToken=0,feedFailure=false,feedReady=false;
try{
 const saved=JSON.parse(localStorage.getItem("aloCity")||"null");
 if(saved?.city&&typeof saved.city==="string"&&saved.city.length<=70&&slug(saved.city)&&states.includes(saved.state)){city=saved.city;state=saved.state;}
}catch{}
if(params.get("cidade")&&params.get("cidade").length<=70&&slug(params.get("cidade"))&&states.includes(params.get("uf"))){city=params.get("cidade");state=params.get("uf");}
if(sharedId&&!/^[A-Za-z0-9]{20}$/.test(sharedId))sharedId=null;
function el(tag,cls,content){const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e}
function btn(label,fn,cls="secondary"){const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;}
function msg(message,error=false){const t=$("toast");t.textContent=message;t.classList.toggle("error",error);t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,4000);}
function show(id){const d=$(id);if(!d.open)d.showModal();}
function hide(id){const d=$(id);if(d.open)d.close();}
function saveCity(){try{localStorage.setItem("aloCity",JSON.stringify({city,state}));}catch{}}
function reports(){return collection(db,"cities",cityKey(city,state),"reports")}
function reportRef(item){return doc(db,"cities",item.cityId,"reports",item.id)}
function setNotice(text,error=false){$("feedNotice").textContent=text;$("feedNotice").classList.toggle("error",error);}
function friendly(err){
 const c=err?.code||"";
 if(c.includes("permission-denied"))return "Acesso não autorizado. Confira as regras do Firestore ou sua permissão de acesso.";
 if(c.includes("unauthorized-domain"))return "O domínio ainda precisa ser autorizado no Firebase Authentication.";
 if(c.includes("popup-blocked"))return "O navegador bloqueou a janela de login. Permita pop-ups e tente novamente.";
 if(c.includes("popup-closed")||c.includes("cancelled-popup"))return "Login cancelado. Tente novamente quando quiser.";
 if(c.includes("resource-exhausted"))return "Limite temporário do serviço atingido. Tente mais tarde.";
 if(c.includes("unavailable")||c.includes("network"))return "Falha na conexão. Confira a internet e tente novamente.";
 return "Não foi possível concluir. Tente novamente.";
}
async function login(){
 try{await signInWithPopup(auth,new GoogleAuthProvider());return true;}
 catch(err){msg(friendly(err),true);return false;}
}
async function requireLogin(){return !!auth.currentUser||await login();}
function buildCategories(){
 $("categories").replaceChildren();
 for(const [id,emoji,label] of categories){
  const b=el("button","category-card"+(selected===id?" selected":""));b.type="button";b.setAttribute("aria-pressed",String(selected===id));b.append(el("span","category-emoji",emoji),el("strong","",label));
  b.onclick=()=>{selected=selected===id?"all":id;buildCategories();render();$("feedSection").scrollIntoView({behavior:"smooth"});};$("categories").append(b);
 }
}
function updateCity(){
 $("cityLabel").textContent=city+" · "+state;$("cityInput").value=city;$("stateInput").value=state;
}
function startFeed(){
 if(unsubscribe)unsubscribe();
 const token=++loadToken;items=[];feedFailure=false;feedReady=false;
 $("feed").replaceChildren();setNotice("Conectando à cidade…");updateStats();
 unsubscribe=onSnapshot(query(reports(),orderBy("publishedAt","desc"),limit(40)), async snap=>{
  if(token!==loadToken)return;
  const key=cityKey(city,state);const base=snap.docs.map(s=>({id:s.id,cityId:key,...s.data()}));
  if(sharedId&&!base.some(r=>r.id===sharedId)){
   try{const s=await getDoc(doc(db,"cities",key,"reports",sharedId));if(s.exists())base.unshift({id:s.id,cityId:key,...s.data()});else msg("Ocorrência não encontrada ou removida.",true);}
   catch(e){msg(friendly(e),true);}
  }
  if(token!==loadToken)return;items=base;feedFailure=false;feedReady=true;render();if(sharedId){const node=document.getElementById("report-"+sharedId);if(node)node.scrollIntoView({behavior:"smooth",block:"center"});sharedId=null;}
 },err=>{if(token!==loadToken)return;feedFailure=true;feedReady=false;setNotice(friendly(err),true);updateStats();});
}
function age(timestamp){
 const ms=timestamp?.toMillis?.();if(!ms)return "Agora";
 const minutes=Math.max(0,Math.floor((Date.now()-ms)/60000));
 if(minutes<1)return "Agora";if(minutes<60)return minutes+" min atrás";
 const h=Math.floor(minutes/60);if(h<24)return h+" h atrás";const d=Math.floor(h/24);return d+" dia"+(d===1?"":"s")+" atrás";
}
function statusLabel(s){return ({open:"Em aberto",resolved:"Resolvida",pending:"Em análise",approved:"Publicada",rejected:"Não aprovada"})[s]||"—";}
function statusBadge(s){return el("span","badge "+(s==="resolved"||s==="approved"?"resolved":s==="rejected"?"rejected":""),statusLabel(s));}
function photoNode(value){
 if(typeof value!=="string"||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value))return null;
 const image=el("img","card-photo");image.src=value;image.loading="lazy";image.alt="Foto da ocorrência";return image;
}
function updateStats(){
 for(const [id,count] of [["statOpen",items.filter(x=>x.status==="open").length],["statResolved",items.filter(x=>x.status==="resolved").length],["statConfirm",items.reduce((n,x)=>n+(x.confirmations||0),0)]])$(id).textContent=feedReady?String(count):"—";
}
function filtered(){
 const st=$("statusFilter").value,s=$("sortFilter").value;
 return items.filter(r=>(selected==="all"||r.category===selected)&&(st==="all"||r.status===st)).sort((a,b)=>s==="popular"?(b.confirmations||0)-(a.confirmations||0):(b.publishedAt?.toMillis?.()||0)-(a.publishedAt?.toMillis?.()||0));
}
function makeCard(r,mode="public"){
 const [_,emoji,label]=cat(r.category);
 const card=el("article","report-card");if(mode==="public")card.id="report-"+r.id;
 const head=el("div","card-top");head.append(el("h3","",emoji+" "+label),statusBadge(r.status));card.append(head,el("p","report-location",r.place+" · "+r.city+" / "+r.state));
 const image=photoNode(r.photo);if(image)card.append(image);
 card.append(el("p","",r.description));
 const meta=el("div","report-meta");meta.append(el("span","","Gravidade: "+({low:"baixa",medium:"moderada",high:"alta"}[r.severity]||"—")),el("span","",age(r.createdAt)));
 if(mode==="public")meta.append(el("span","",(r.confirmations||0)+" confirmações"),el("span","",(r.repairs||0)+" sinais de reparo"));
 card.append(meta);
 const actions=el("div","report-actions");
 if(mode==="public"){
  if(r.status==="open"){
   actions.append(btn("✓ Ainda acontece",()=>vote(r,"confirm"),""),btn("Reparo feito",()=>vote(r,"repair"),""));
  }
  actions.append(btn("Compartilhar",()=>share(r),"share"),btn("Denunciar",()=>vote(r,"flag"),""));
  if(isAdmin){
   actions.append(btn(r.status==="open"?"Marcar resolvida":"Reabrir",()=>moderateStatus(r),""),btn("Remover",()=>removeReport(r),"danger"));
   if(r.flags)meta.append(el("span","",r.flags+" denúncias"));
  }
 } else if(mode==="admin"){
  actions.append(btn("Aprovar",()=>review(r,true),"share"),btn("Rejeitar",()=>review(r,false),"danger"));
 }
 if(actions.children.length)card.append(actions);return card;
}
function render(){
 updateStats();const records=filtered();$("feedHeading").textContent=selected==="all"?"Ocorrências recentes":cat(selected)[2];
 $("feedSubtitle").textContent=city+" · "+state;
 $("feed").replaceChildren(...records.map(r=>makeCard(r)));
 if(!feedFailure&&feedReady)setNotice(records.length?"":"Nenhuma ocorrência encontrada. Seja o primeiro a contribuir!");
 else if(!feedFailure)setNotice("Conectando à cidade…");
 if(!$("mapPanel").hidden)renderMap(records);
}
function openMap(scroll=true){$("mapPanel").hidden=false;$("toggleMap").textContent="Ocultar mapa";$("navMap").classList.add("active");$("navHome").classList.remove("active");renderMap(filtered());if(scroll)$("mapPanel").scrollIntoView({behavior:"smooth",block:"center"});}
function closeMap(){$("mapPanel").hidden=true;$("toggleMap").textContent="⌖ Mapa";$("navMap").classList.remove("active");$("navHome").classList.add("active");}
function renderMap(records){
 if(!window.L){$("mapNote").textContent="O mapa não pôde ser carregado. Verifique a conexão.";return;}
 if(!map){map=L.map("map").setView([-14.2,-51.9],4);L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"&copy; OpenStreetMap contributors"}).addTo(map);layer=L.layerGroup().addTo(map);}
 layer.clearLayers();const coordinates=[];
 for(const r of records){
  if(typeof r.lat!=="number"||typeof r.lng!=="number"||!Number.isFinite(r.lat)||!Number.isFinite(r.lng))continue;
  const loc=[r.lat,r.lng];coordinates.push(loc);
  const marker=L.marker(loc,{icon:L.divIcon({className:"map-marker",html:cat(r.category)[1],iconSize:[35,35],iconAnchor:[17,17]})}).addTo(layer);
  const pop=document.createElement("div");pop.append(el("strong","",cat(r.category)[2]),el("p","",r.place),btn("Ver relato",()=>document.getElementById("report-"+r.id)?.scrollIntoView({behavior:"smooth"}),"secondary"));marker.bindPopup(pop);
 }
 map.invalidateSize();if(coordinates.length)map.fitBounds(coordinates,{maxZoom:15,padding:[30,30]});else if(cityKey(city,state)==="sp-mogi-guacu")map.setView([-22.37,-46.94],12);else map.setView([-14.2,-51.9],4);
 $("mapNote").textContent=coordinates.length+" ocorrência(s) com ponto no mapa. Localizações aproximadas, informadas pela comunidade.";
}
function share(r){
 const u=new URL(location.href);u.search="";u.hash="";u.searchParams.set("cidade",r.city);u.searchParams.set("uf",r.state);u.searchParams.set("ocorrencia",r.id);
 const text="Alô Cidade: "+cat(r.category)[2]+" em "+r.place+", "+r.city+" — "+statusLabel(r.status)+". Veja e acompanhe: "+u.href;
 window.open("https://wa.me/?text="+encodeURIComponent(text),"_blank","noopener,noreferrer");
}
async function vote(r,kind){
 if(!await requireLogin())return;
 const current=auth.currentUser;if(!current)return;
 const ref=reportRef(r),v=doc(ref,"votes",current.uid+"_"+kind);
 const field={confirm:"confirmations",repair:"repairs",flag:"flags"}[kind];
 try{
  await runTransaction(db,async tx=>{
   const s=await tx.get(ref),existing=await tx.get(v);
   if(!s.exists())throw new Error("missing");
   if(existing.exists())throw new Error("duplicated");
   if(kind!=="flag"&&s.data().status!=="open")throw new Error("closed");
   tx.set(v,{kind,createdAt:serverTimestamp()});
   tx.update(ref,{[field]:s.data()[field]+1});
  });
  msg(kind==="flag"?"Denúncia registrada para revisão.":kind==="repair"?"Sinalização de reparo registrada!":"Confirmação registrada!");
 }catch(e){msg(e.message==="duplicated"?"Você já contribuiu nesta ocorrência.":e.message==="closed"?"Essa ocorrência já foi resolvida.":friendly(e),true);}
}
async function openReport(category){
 if(!await requireLogin())return;
 hide("profileDialog");if(category&&category!=="all")$("reportCategory").value=category;
 $("reportState").textContent="";show("reportDialog");
}
function captureGPS(){
 if(!navigator.geolocation){$("gpsLabel").textContent="GPS indisponível neste dispositivo.";return;}
 const button=$("gpsButton");button.disabled=true;$("gpsLabel").textContent="Buscando localização…";
 navigator.geolocation.getCurrentPosition(p=>{
  gps={lat:Number(p.coords.latitude.toFixed(4)),lng:Number(p.coords.longitude.toFixed(4))};
  $("gpsLabel").textContent="Localização aproximada adicionada.";$("gpsButton").textContent="✓ Atualizar localização";button.disabled=false;
 },()=>{button.disabled=false;$("gpsLabel").textContent="Não foi possível obter o GPS. Informe o bairro/rua manualmente.";},{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
}
async function compressPhoto(file){
 if(!file||!file.type.startsWith("image/")||file.size>20*1024*1024)throw new Error("Selecione uma foto de até 20 MB.");
 const url=URL.createObjectURL(file),im=new Image();
 try{
  await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;im.src=url;});
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
  for(const size of [600,480,360,280,220]){
   const scale=Math.min(1,size/Math.max(im.width,im.height));canvas.width=Math.max(1,Math.round(im.width*scale));canvas.height=Math.max(1,Math.round(im.height*scale));
   ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);
   for(const quality of [.65,.48,.32]){const data=canvas.toDataURL("image/jpeg",quality);if(data.length<=48000)return data;}
  }
  throw new Error("A imagem é muito grande para a versão gratuita.");
 }finally{URL.revokeObjectURL(url);}
}
async function setPhoto(){
 const generation=++photoGeneration;photo="";$("photoPreview").hidden=true;const file=$("reportPhoto").files[0];
 if(!file){photoBusy=false;$("submitReport").disabled=false;return;}
 photoBusy=true;$("submitReport").disabled=true;$("reportState").textContent="Preparando foto…";
 try{const data=await compressPhoto(file);if(generation!==photoGeneration)return;photo=data;$("photoPreview").src=photo;$("photoPreview").hidden=false;$("reportState").textContent="";}
 catch(e){if(generation!==photoGeneration)return;$("reportPhoto").value="";$("reportState").textContent=e.message||"Imagem inválida.";}
 finally{if(generation===photoGeneration){photoBusy=false;$("submitReport").disabled=false;}}
}
$("reportForm").addEventListener("submit",async e=>{
 e.preventDefault();const current=auth.currentUser;if(photoBusy||!current)return;
 const place=$("reportPlace").value.trim(),description=$("reportDescription").value.trim();
 if(place.length<3||description.length<5){$("reportState").textContent="Informe um local e uma descrição válidos.";return;}
 const button=$("submitReport");button.disabled=true;$("reportState").textContent="Enviando…";
 try{
  await addDoc(collection(db,"submissions"),{uid:current.uid,city,cityId:cityKey(city,state),state,category:$("reportCategory").value,place,description,severity:$("reportSeverity").value,lat:gps?.lat??null,lng:gps?.lng??null,photo,status:"pending",createdAt:serverTimestamp()});
  $("reportForm").reset();photo="";gps=null;$("photoPreview").hidden=true;$("gpsLabel").textContent="Opcional · ponto aproximado publicado";$("gpsButton").textContent="⌖ Usar localização atual";hide("reportDialog");msg("Relato enviado! Acompanhe a análise em Meus relatos.");
 }catch(err){$("reportState").textContent=friendly(err);}
 finally{button.disabled=false;}
});
async function showMine(){
 if(!await requireLogin())return;hide("profileDialog");show("mineDialog");const root=$("mineList");root.textContent="Carregando…";
 try{const s=await getDocs(query(collection(db,"submissions"),where("uid","==",auth.currentUser.uid),limit(50)));
 const records=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));root.replaceChildren(...records.map(r=>makeCard(r,"mine")));if(!records.length)root.textContent="Você ainda não enviou relatos.";}
 catch(err){root.textContent=friendly(err);}
}
async function loadAdmin(){
 if(!isAdmin)return;const root=$("adminList");root.textContent="Carregando fila…";
 try{const s=await getDocs(query(collection(db,"submissions"),where("status","==","pending"),limit(50)));
 const records=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.createdAt?.toMillis?.()||0)-(b.createdAt?.toMillis?.()||0));root.replaceChildren(...records.map(r=>makeCard(r,"admin")));if(!records.length)root.textContent="Nenhum relato aguardando revisão.";}
 catch(err){root.textContent=friendly(err);}
}
async function review(r,approve){
 if(!isAdmin||!confirm(approve?"Confirmar a publicação deste relato?":"Rejeitar este relato?"))return;
 try{
  const source=doc(db,"submissions",r.id);
  await runTransaction(db,async tx=>{
   const s=await tx.get(source);if(!s.exists()||s.data().status!=="pending")throw new Error("reviewed");
   const d=s.data();
   if(approve){
    if(d.cityId!==cityKey(d.city,d.state))throw new Error("city");
    const {uid,status,...publicData}=d;
    const target=doc(db,"cities",d.cityId,"reports",r.id);tx.set(target,{...publicData,status:"open",publishedAt:serverTimestamp(),confirmations:0,repairs:0,flags:0});
   }
   tx.update(source,{status:approve?"approved":"rejected"});
  });msg(approve?"Ocorrência publicada.":"Relato rejeitado.");loadAdmin();
 }catch(err){msg(err.message==="city"?"Cidade inconsistente: rejeite o relato.":err.message==="reviewed"?"Relato já analisado.":friendly(err),true);}
}
async function moderateStatus(r){
 if(!isAdmin||!confirm(r.status==="open"?"Marcar como resolvida?":"Reabrir ocorrência?"))return;
 try{await updateDoc(reportRef(r),{status:r.status==="open"?"resolved":"open"});msg("Situação atualizada.");}catch(e){msg(friendly(e),true);}
}
async function removeReport(r){
 if(!isAdmin||!confirm("Remover esta ocorrência do mapa público?"))return;
 try{await deleteDoc(reportRef(r));msg("Ocorrência removida.");}catch(e){msg(friendly(e),true);}
}
function profile(){
 const root=$("profileContent");root.replaceChildren();
 const box=el("div","profile-box");
 if(user){box.append(el("strong","",user.displayName||"Conta Google"),el("p","muted",user.email||""),btn("Sair da conta",async()=>{await signOut(auth);hide("profileDialog");msg("Você saiu.");}));
 // UID is visible only to the signed-in account for administrator setup.
 const uid=el("p","muted","UID: "+user.uid);box.append(uid,btn("Copiar UID",async()=>{try{await navigator.clipboard.writeText(user.uid);msg("UID copiado.");}catch{msg("Copie o UID exibido acima.",true);}}));
 }else{box.append(el("p","","Entre com sua conta Google para registrar e confirmar ocorrências."),btn("Entrar com Google",login,"primary"));}
 root.append(box);$("adminButton").hidden=!isAdmin;
}
onAuthStateChanged(auth,async u=>{
 user=u;isAdmin=false;$("profileButton").textContent=u?(u.displayName?.split(" ")[0]||"Perfil"):"Entrar";profile();render();
 if(u){try{const snap=await getDoc(doc(db,"admins",u.uid));if(auth.currentUser?.uid===u.uid)isAdmin=snap.exists()&&snap.data().enabled===true;}catch{} if(auth.currentUser?.uid===u.uid){profile();render();}}
 else{hide("adminDialog");hide("mineDialog");hide("reportDialog");}
});
for(const s of states)$("stateInput").append(new Option(s,s));
for(const [id,emoji,label] of categories)$("reportCategory").append(new Option(emoji+" "+label,id));
$("cityButton").onclick=()=>{updateCity();show("cityDialog");};
$("cityForm").onsubmit=e=>{e.preventDefault();const value=$("cityInput").value.trim();if(!slug(value)||value.length<2){msg("Digite um município válido.",true);return;}city=value;state=$("stateInput").value;selected="all";sharedId=null;saveCity();updateCity();hide("cityDialog");buildCategories();startFeed();};
$("heroReport").onclick=()=>openReport(selected);$("navReport").onclick=()=>openReport(selected);
$("gpsButton").onclick=captureGPS;$("reportPhoto").onchange=setPhoto;
$("clearFilters").onclick=()=>{selected="all";$("statusFilter").value="all";$("sortFilter").value="recent";buildCategories();render();};
$("statusFilter").onchange=render;$("sortFilter").onchange=render;
$("toggleMap").onclick=()=>{$("mapPanel").hidden?openMap(false):closeMap();};$("navMap").onclick=()=>openMap();
$("navHome").onclick=()=>{closeMap();window.scrollTo({top:0,behavior:"smooth"});};
$("profileButton").onclick=$("navProfile").onclick=()=>{profile();show("profileDialog");};
$("navMine").onclick=$("myReportsBtn").onclick=showMine;
$("adminButton").onclick=()=>{if(isAdmin){hide("profileDialog");show("adminDialog");loadAdmin();}};
$("refreshAdmin").onclick=loadAdmin;$("privacyButton").onclick=()=>show("privacyDialog");
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>hide(b.dataset.close));
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;$("installButton").hidden=false;});
$("installButton").onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;$("installButton").hidden=true;}};
if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
updateCity();buildCategories();startFeed();
