const API = "/api";
const $ = (id) => document.getElementById(id);
const panels = ["homePanel","registerPanel","uploadPanel","galleryPanel"];
let participant = readSession();
let selectedFiles = [];
let deferredInstall = null;

function readSession(){try{return JSON.parse(localStorage.getItem("riseupParticipant")||"null")}catch{return null}}
function saveSession(value){participant=value;localStorage.setItem("riseupParticipant",JSON.stringify(value))}
function clearSession(){participant=null;localStorage.removeItem("riseupParticipant")}
function showPanel(id){panels.forEach(p=>$(p).hidden=p!==id);window.scrollTo({top:0,behavior:"smooth"})}
function message(id,text,kind=""){const el=$(id);el.textContent=text;el.className="form-message"+(kind?" "+kind:"")}
async function api(path,options={}){const headers=new Headers(options.headers||{});if(participant?.token)headers.set("Authorization","Bearer "+participant.token);const response=await fetch(API+path,{...options,headers});let data={};try{data=await response.json()}catch{}if(!response.ok)throw new Error(data.error||data.message||"Não foi possível concluir. Tente novamente.");return data}

async function checkHealth(){
  const status=$("serviceStatus");
  try{const result=await fetch(API+"/health").then(r=>r.json());if(result.ready){status.textContent="Álbum pronto para receber fotografias";status.classList.add("ready")}else{status.textContent="Estamos finalizando a preparação do álbum";status.classList.add("error")}}
  catch{status.textContent="Conexão com o álbum indisponível no momento";status.classList.add("error")}
}

function openUpload(){if(participant){$("welcomeName").textContent=participant.name;showPanel("uploadPanel")}else showPanel("registerPanel")}
$("startButton").addEventListener("click",openUpload);
$("openGalleryButton").addEventListener("click",()=>{showPanel("galleryPanel");loadGallery()});
$("myGalleryButton").addEventListener("click",()=>{showPanel("galleryPanel");loadGallery()});
$("galleryUploadButton").addEventListener("click",openUpload);
$("refreshGallery").addEventListener("click",loadGallery);
document.querySelectorAll("[data-back]").forEach(button=>button.addEventListener("click",()=>showPanel(button.dataset.back)));
$("changeParticipant").addEventListener("click",()=>{clearSession();showPanel("registerPanel")});

$("participantPhone").addEventListener("input",e=>{
  const digits=e.target.value.replace(/\D/g,"").slice(0,13);
  if(digits.length<=2)e.target.value=digits;
  else if(digits.length<=7)e.target.value="("+digits.slice(0,2)+") "+digits.slice(2);
  else e.target.value="("+digits.slice(0,2)+") "+digits.slice(2,digits.length-4)+"-"+digits.slice(-4);
});

$("registerForm").addEventListener("submit",async e=>{
  e.preventDefault();message("registerMessage","Cadastrando…");
  const name=$("participantName").value.trim(),whatsapp=$("participantPhone").value.trim();
  try{
    const result=await api("/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,whatsapp,consentAlbum:$("albumConsent").checked})});
    saveSession({id:result.participant.id,name:result.participant.name,token:result.token});
    $("welcomeName").textContent=name;message("registerMessage","Cadastro realizado.","success");showPanel("uploadPanel");
  }catch(err){message("registerMessage",err.message)}
});

function addFiles(fileList){
  const incoming=Array.from(fileList||[]).filter(file=>file.type.startsWith("image/"));
  if(!incoming.length)return;
  selectedFiles=[...selectedFiles,...incoming].slice(0,8);
  renderPreviews();
}
$("cameraInput").addEventListener("change",e=>{addFiles(e.target.files);e.target.value=""});
$("galleryInput").addEventListener("change",e=>{addFiles(e.target.files);e.target.value=""});
$("clearSelection").addEventListener("click",()=>{selectedFiles=[];renderPreviews()});

function renderPreviews(){
  const area=$("selectedArea"),grid=$("previewGrid");
  grid.replaceChildren();
  area.hidden=selectedFiles.length===0;
  $("selectedCount").textContent=selectedFiles.length+" "+(selectedFiles.length===1?"foto selecionada":"fotos selecionadas");
  selectedFiles.forEach(file=>{
    const tile=document.createElement("div");tile.className="preview-item";
    const img=document.createElement("img");img.alt="Prévia da fotografia";img.src=URL.createObjectURL(file);
    const size=document.createElement("span");size.textContent=(file.size/1024/1024).toFixed(1)+" MB";
    tile.append(img,size);grid.append(tile);
  });
}

$("uploadButton").addEventListener("click",async()=>{
  if(!participant||!selectedFiles.length)return;
  const button=$("uploadButton"),progress=$("uploadProgress"),bar=$("progressBar");
  button.disabled=true;button.textContent="Enviando…";progress.hidden=false;bar.style.width="15%";message("uploadMessage","Enviando as fotografias. Não feche esta página.");
  try{
    const form=new FormData();selectedFiles.forEach(file=>form.append("photos",file,file.name));
    bar.style.width="55%";
    const result=await api("/photos",{method:"POST",body:form});
    bar.style.width="100%";selectedFiles=[];renderPreviews();
    message("uploadMessage",result.message||"Fotografias enviadas com sucesso!","success");
    button.textContent="Enviar mais fotografias";
    setTimeout(()=>{progress.hidden=true;bar.style.width="0%"},900);
  }catch(err){message("uploadMessage",err.message);bar.style.width="0%"}
  finally{button.disabled=false;if(button.textContent==="Enviando…")button.textContent="Enviar fotografias ↑"}
});

let galleryCursor=null,galleryLoading=false;
async function loadGallery(append=false){
  if(galleryLoading)return;
  galleryLoading=true;
  const grid=$("galleryGrid");
  if(!append){grid.replaceChildren();galleryCursor=null;$("loadMoreGallery").hidden=true;message("galleryMessage","Carregando fotografias…")}
  try{
    const query=galleryCursor?"?cursor="+encodeURIComponent(galleryCursor):"";
    const result=await api("/photos"+query);
    if(!append&&!result.photos?.length){
      const empty=document.createElement("div");empty.className="empty-gallery";empty.textContent="O álbum está esperando as primeiras fotografias. Que tal enviar a sua?";grid.append(empty);
    }else{
      (result.photos||[]).forEach(photo=>{
        const button=document.createElement("button");button.className="gallery-tile";button.type="button";button.setAttribute("aria-label","Abrir fotografia");
        const img=document.createElement("img");img.loading="lazy";img.alt="Fotografia compartilhada na festa";img.src=API+"/photos/"+encodeURIComponent(photo.id)+"/image";
        button.append(img);button.addEventListener("click",()=>openPhoto(photo.id));grid.append(button);
      });
    }
    galleryCursor=result.nextCursor||null;
    $("loadMoreGallery").hidden=!galleryCursor;
    message("galleryMessage",result.total?"Fotografias compartilhadas pela comunidade Rise Up.":"");
  }catch(err){message("galleryMessage",err.message)}
  finally{galleryLoading=false}
}
$("loadMoreGallery").addEventListener("click",()=>loadGallery(true));
function openPhoto(id){const src=API+"/photos/"+encodeURIComponent(id)+"/image";$("dialogPhoto").src=src;$("downloadPhoto").href=src;$("downloadPhoto").setAttribute("download","rise-up-"+id+".jpg");$("photoDialog").showModal()}
$("closePhotoDialog").addEventListener("click",()=>$("photoDialog").close());
$("photoDialog").addEventListener("click",e=>{if(e.target===$("photoDialog"))$("photoDialog").close()});

window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();deferredInstall=event;$("installButton").hidden=false});
$("installButton").addEventListener("click",async()=>{if(!deferredInstall){alert("No navegador, use o menu e escolha 'Adicionar à tela inicial'.");return}deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$("installButton").hidden=true});

if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("/memorias/sw.js",{scope:"/memorias/"}).catch(()=>{}))}
if(participant){$("welcomeName").textContent=participant.name}
showPanel("homePanel");checkHealth();