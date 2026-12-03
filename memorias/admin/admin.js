let adminToken=sessionStorage.getItem("riseupAdminToken")||"";
const $=id=>document.getElementById(id);
async function call(path,options={}){const headers=new Headers(options.headers||{});if(adminToken)headers.set("Authorization","Bearer "+adminToken);const r=await fetch("/api"+path,{...options,headers});let data={};try{data=await r.json()}catch{}if(!r.ok)throw new Error(data.error||"Não foi possível concluir.");return data}
function say(text,kind=""){const el=$("adminMessage");el.textContent=text;el.className="form-message"+(kind?" "+kind:"")}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();say("Verificando…");try{const result=await call("/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pin:$("pin").value})});adminToken=result.token;sessionStorage.setItem("riseupAdminToken",adminToken);$("pin").value="";say("Acesso liberado.","success");await load()}catch(err){say(err.message)}});
async function load(){try{const result=await call("/admin/photos");const root=$("adminPhotos");root.replaceChildren();$("totalLabel").textContent=(result.photos?.length||0)+" fotografias · dados de participantes";$("adminList").hidden=false;$("loginForm").hidden=true;
(result.photos||[]).forEach(photo=>{const row=document.createElement("article");row.className="admin-photo";const img=document.createElement("img");if(photo.status==="published")img.src="/api/photos/"+encodeURIComponent(photo.id)+"/image";else img.alt="Fotografia oculta";
const details=document.createElement("div");const name=document.createElement("strong");name.textContent=photo.name;const phone=document.createElement("p");phone.textContent="WhatsApp: "+photo.whatsapp;const date=document.createElement("p");date.textContent=new Date(photo.created_at).toLocaleString("pt-BR")+" · "+photo.status;details.append(name,phone,date);
const actions=document.createElement("div");actions.className="admin-actions";const toggle=document.createElement("button");toggle.textContent=photo.status==="published"?"Ocultar":"Publicar";toggle.addEventListener("click",()=>change(photo.id,photo.status==="published"?"hidden":"published"));const del=document.createElement("button");del.textContent="Excluir";del.className="danger";del.addEventListener("click",()=>removePhoto(photo.id));actions.append(toggle,del);row.append(img,details,actions);root.append(row)});
if(!result.photos?.length){const p=document.createElement("p");p.textContent="Ainda não há fotografias.";root.append(p)}
}catch(err){say(err.message);if(err.message.includes("autorizado"))logout()}}
async function change(id,status){try{await call("/admin/photos/"+encodeURIComponent(id),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status})});await load()}catch(err){say(err.message)}}
async function removePhoto(id){if(!confirm("Excluir permanentemente esta fotografia?"))return;try{await call("/admin/photos/"+encodeURIComponent(id),{method:"DELETE"});await load()}catch(err){say(err.message)}}
function logout(){adminToken="";sessionStorage.removeItem("riseupAdminToken");$("adminList").hidden=true;$("loginForm").hidden=false;say("Sessão encerrada.")}
$("logout").addEventListener("click",logout);
if(adminToken)load();
$("exportContacts").addEventListener("click",async()=>{
  try{
    const result=await call("/admin/participants");
    const rows=[["Nome","WhatsApp","Fotografias","Cadastro"],...(result.participants||[]).map(p=>[p.name,p.whatsapp,p.photo_count,p.created_at])];
    const csv=String.fromCharCode(65279)+rows.map(row=>row.map(value=>'"'+String(value??"").replace(/"/g,'""')+'"').join(";")).join(String.fromCharCode(13,10));
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download="participantes-rise-up.csv";link.click();URL.revokeObjectURL(url);
  }catch(err){say(err.message)}
});
