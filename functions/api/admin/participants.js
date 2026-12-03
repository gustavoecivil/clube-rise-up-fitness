import {json,adminFrom} from "../../_shared/auth.js";
export async function onRequestGet({request,env}) {
  if(!env.DB||!await adminFrom(request,env))return json({error:"Acesso não autorizado."},401);
  const result=await env.DB.prepare("SELECT u.id,u.name,u.whatsapp,u.created_at,COUNT(p.id) AS photo_count FROM participants u LEFT JOIN photos p ON p.participant_id=u.id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 2000").all();
  return json({participants:result.results||[]});
}