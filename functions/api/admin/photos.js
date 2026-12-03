import {json,adminFrom} from "../../_shared/auth.js";
export async function onRequestGet({request,env}) {
  if(!env.DB)return json({error:"Banco de dados indisponível."},503);
  if(!await adminFrom(request,env))return json({error:"Acesso não autorizado."},401);
  const result=await env.DB.prepare("SELECT p.id,p.status,p.content_type,p.size_bytes,p.created_at,u.name,u.whatsapp FROM photos p JOIN participants u ON u.id=p.participant_id ORDER BY p.created_at DESC LIMIT 500").all();
  return json({photos:result.results||[]});
}