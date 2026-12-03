import {json,participantFrom} from "../_shared/auth.js";
const MAX_FILE_BYTES=15*1024*1024;
const MAX_FILES=8;
const MAX_TOTAL_BYTES=60*1024*1024;
const MAX_TOTAL_PHOTOS=1500;
const MAX_TOTAL_PER_PARTICIPANT=30;
const MIME_EXT={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/heic":"heic","image/heif":"heif"};

export async function onRequestGet({request,env}) {
  if(!env.DB)return json({error:"Álbum em preparação."},503);
  const cursor=new URL(request.url).searchParams.get("cursor");
  try{
    let result;
    if(cursor&&cursor.includes("|")){
      const [createdAt,id]=cursor.split("|");
      result=await env.DB.prepare("SELECT id,content_type,size_bytes,created_at FROM photos WHERE status='published' AND (created_at < ? OR (created_at = ? AND id < ?)) ORDER BY created_at DESC,id DESC LIMIT 61").bind(createdAt,createdAt,id).all();
    }else{
      result=await env.DB.prepare("SELECT id,content_type,size_bytes,created_at FROM photos WHERE status='published' ORDER BY created_at DESC,id DESC LIMIT 61").all();
    }
    const rows=result.results||[];
    const hasMore=rows.length>60;
    const page=rows.slice(0,60);
    const last=page[page.length-1];
    return json({photos:page,nextCursor:hasMore&&last?last.created_at+"|"+last.id:null,total:page.length});
  }catch{return json({error:"Não foi possível carregar o álbum."},500)}
}
export async function onRequestPost({request,env}) {
  if(!env.DB||!env.PHOTOS||!env.SESSION_SECRET)return json({error:"O envio de fotografias ainda está sendo preparado."},503);
  const participant=await participantFrom(request,env);
  if(!participant)return json({error:"Sua identificação expirou. Entre novamente para enviar fotografias."},401);
  let form;
  try{form=await request.formData()}catch{return json({error:"Não conseguimos ler os arquivos selecionados."},400)}
  const files=form.getAll("photos").filter(value=>value&&typeof value==="object"&&"size" in value);
  if(!files.length)return json({error:"Escolha pelo menos uma fotografia."},400);
  if(files.length>MAX_FILES)return json({error:"Envie no máximo 8 fotografias por vez."},400);
  for(const file of files){
    if(!MIME_EXT[file.type])return json({error:"Formato não aceito. Use JPG, PNG, WebP ou HEIC."},415);
    if(file.size<=0||file.size>MAX_FILE_BYTES)return json({error:"Cada fotografia deve ter até 15 MB."},413);
  if(files.reduce((sum,file)=>sum+file.size,0)>MAX_TOTAL_BYTES)return json({error:"O total por envio deve ser de até 60 MB. Divida em mais de um envio."},413);
  }
  const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM photos WHERE participant_id=?").bind(participant.sub).first();
  if((count?.total||0)+files.length>MAX_TOTAL_PER_PARTICIPANT)return json({error:"Este participante atingiu o limite de 30 fotografias."},429);
  const globalCount=await env.DB.prepare("SELECT COUNT(*) AS total FROM photos").first();
  if((globalCount?.total||0)+files.length>MAX_TOTAL_PHOTOS)return json({error:"O limite total do álbum foi atingido. Procure a organização."},429);
  const saved=[];
  try{
    for(const file of files){
      const id=crypto.randomUUID(),createdAt=new Date().toISOString();
      const objectKey=participant.sub+"/"+id+"."+MIME_EXT[file.type];
      await env.PHOTOS.put(objectKey,file.stream(),{
        httpMetadata:{contentType:file.type,cacheControl:"public, max-age=3600"},
        customMetadata:{participantId:participant.sub,photoId:id}
      });
      try{
        await env.DB.prepare("INSERT INTO photos (id,participant_id,object_key,content_type,size_bytes,original_name,status,created_at) VALUES (?,?,?,?,?,?,?,?)")
          .bind(id,participant.sub,objectKey,file.type,file.size,String(file.name||"foto").slice(0,120),"published",createdAt).run();
      }catch(error){await env.PHOTOS.delete(objectKey);throw error}
      saved.push({id,createdAt});
    }
    return json({message:saved.length+" fotografia(s) enviada(s) com sucesso!",photos:saved},201);
  }catch(error){
    return json({error:"Algumas fotografias não puderam ser salvas. Confira sua conexão e tente novamente."},500);
  }
}