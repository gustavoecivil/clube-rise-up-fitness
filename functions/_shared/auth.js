const encoder = new TextEncoder();

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
}
function fromBase64Url(value) {
  const normalized=value.replace(/-/g,"+").replace(/_/g,"/");
  const padded=normalized+"=".repeat((4-normalized.length%4)%4);
  const binary=atob(padded);
  return Uint8Array.from(binary,char=>char.charCodeAt(0));
}
async function hmacKey(secret, usages) {
  return crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,usages);
}
export async function signToken(payload,secret) {
  if(!secret) throw new Error("SESSION_SECRET não configurado");
  const body=toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key=await hmacKey(secret,["sign"]);
  const signature=new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(body)));
  return body+"."+toBase64Url(signature);
}
export async function verifyToken(token,secret) {
  if(!token||!secret)return null;
  const parts=token.split(".");
  if(parts.length!==2)return null;
  try{
    const key=await hmacKey(secret,["verify"]);
    const valid=await crypto.subtle.verify("HMAC",key,fromBase64Url(parts[1]),encoder.encode(parts[0]));
    if(!valid)return null;
    const payload=JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    if(!payload.exp||payload.exp<Date.now()/1000)return null;
    return payload;
  }catch{return null}
}
export function json(data,status=200,extraHeaders={}) {
  return new Response(JSON.stringify(data),{status,headers:{
    "Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff",
    ...extraHeaders
  }});
}
export function bearer(request) {
  const value=request.headers.get("Authorization")||"";
  return value.startsWith("Bearer ")?value.slice(7):"";
}
export async function participantFrom(request,env) {
  const payload=await verifyToken(bearer(request),env.SESSION_SECRET);
  return payload?.role==="participant"?payload:null;
}
export async function adminFrom(request,env) {
  const payload=await verifyToken(bearer(request),env.SESSION_SECRET);
  return payload?.role==="admin"?payload:null;
}
export function backendReady(env) {
  return Boolean(env.DB&&env.PHOTOS&&env.SESSION_SECRET&&env.ADMIN_PIN);
}