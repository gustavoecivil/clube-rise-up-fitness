import {json,signToken} from "../_shared/auth.js";
export async function onRequestPost({request,env}) {
  if(!env.DB||!env.PHOTOS||!env.SESSION_SECRET)return json({error:"O cadastro está sendo preparado. Tente novamente em alguns minutos."},503);
  let body;
  try{body=await request.json()}catch{return json({error:"Dados inválidos."},400)}
  const name=String(body.name||"").trim().replace(/\s+/g," ");
  const whatsapp=String(body.whatsapp||"").trim();
  const digits=whatsapp.replace(/\D/g,"");
  if(name.length<2||name.length>80)return json({error:"Informe seu nome (entre 2 e 80 caracteres)."},400);
  if(digits.length<10||digits.length>13)return json({error:"Informe um WhatsApp válido com DDD."},400);
  if(body.consentAlbum!==true)return json({error:"É necessário autorizar a identificação e a exibição das fotos enviadas no álbum."},400);
  const id=crypto.randomUUID();
  const createdAt=new Date().toISOString();
  try{
    await env.DB.prepare("INSERT INTO participants (id,name,whatsapp,whatsapp_normalized,consent_album,created_at) VALUES (?,?,?,?,?,?)")
      .bind(id,name,whatsapp,digits,1,createdAt).run();
    const token=await signToken({sub:id,role:"participant",exp:Math.floor(Date.now()/1000)+60*60*24*14},env.SESSION_SECRET);
    return json({participant:{id,name},token},201);
  }catch(error){return json({error:"Não conseguimos concluir seu cadastro. Tente novamente."},500)}
}