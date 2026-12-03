import {json} from "../../../_shared/auth.js";
export async function onRequestGet({params,env}) {
  if(!env.DB||!env.PHOTOS)return json({error:"Álbum indisponível."},503);
  const row=await env.DB.prepare("SELECT object_key,content_type FROM photos WHERE id=? AND status='published'").bind(params.id).first();
  if(!row)return new Response("Fotografia não encontrada.",{status:404});
  const object=await env.PHOTOS.get(row.object_key);
  if(!object)return new Response("Arquivo não encontrado.",{status:404});
  const headers=new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Content-Type",row.content_type||"application/octet-stream");
  headers.set("Cache-Control","public, max-age=3600");
  headers.set("X-Content-Type-Options","nosniff");
  headers.set("Content-Disposition","inline");
  return new Response(object.body,{headers});
}