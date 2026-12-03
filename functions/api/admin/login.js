import {json,signToken} from "../../_shared/auth.js";
export async function onRequestPost({request,env}) {
  if(!env.ADMIN_PIN||!env.SESSION_SECRET)return json({error:"Acesso administrativo ainda não configurado."},503);
  let body;try{body=await request.json()}catch{return json({error:"Informe o código de acesso."},400)}
  const pin=String(body.pin||"");
  if(pin.length<4||pin!==env.ADMIN_PIN)return json({error:"Código de acesso incorreto."},401);
  const token=await signToken({sub:"riseup-admin",role:"admin",exp:Math.floor(Date.now()/1000)+60*60*8},env.SESSION_SECRET);
  return json({token,expiresIn:28800});
}