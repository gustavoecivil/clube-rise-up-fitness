import {json,adminFrom} from "../../../_shared/auth.js";
export async function onRequestPatch({request,params,env}) {
  if(!env.DB||!await adminFrom(request,env))return json({error:"Acesso não autorizado."},401);
  let body;try{body=await request.json()}catch{return json({error:"Ação inválida."},400)}
  const status=String(body.status||"");
  if(!["published","hidden"].includes(status))return json({error:"Status inválido."},400);
  const result=await env.DB.prepare("UPDATE photos SET status=? WHERE id=?").bind(status,params.id).run();
  if(!result.meta?.changes)return json({error:"Fotografia não encontrada."},404);
  return json({ok:true,status});
}
export async function onRequestDelete({request,params,env}) {
  if(!env.DB||!env.PHOTOS||!await adminFrom(request,env))return json({error:"Acesso não autorizado."},401);
  const row=await env.DB.prepare("SELECT object_key FROM photos WHERE id=?").bind(params.id).first();
  if(!row)return json({error:"Fotografia não encontrada."},404);
  await env.PHOTOS.delete(row.object_key);
  await env.DB.prepare("DELETE FROM photos WHERE id=?").bind(params.id).run();
  return json({ok:true});
}