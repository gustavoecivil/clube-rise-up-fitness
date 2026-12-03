import {json,backendReady} from "../_shared/auth.js";
export async function onRequestGet({env}) {
  const missing=[];
  if(!env.DB)missing.push("Banco de dados");
  if(!env.PHOTOS)missing.push("Armazenamento de fotografias");
  if(!env.SESSION_SECRET)missing.push("Segurança de sessão");
  if(!env.ADMIN_PIN)missing.push("Acesso administrativo");
  let database=false;
  if(env.DB){try{await env.DB.prepare("SELECT 1 AS ok").first();database=true}catch{}}
  const ready=backendReady(env)&&database;
  return json({ready,database,missing:database?missing:[...missing.filter(x=>x!=="Banco de dados"),"Banco de dados ainda não inicializado"]},ready?200:503);
}