import pg from 'pg';
import {createHash,createPublicKey,verify,randomBytes} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import './validation.js';

const db=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4,idleTimeoutMillis:10000,connectionTimeoutMillis:12000});
db.on('error',()=>{});
const origin='https://guidoboccali.github.io';
const common={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, X-Device, X-Time, X-Nonce, X-Signature',
 'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Max-Age':'3600','Cache-Control':'no-store',
 'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'Referrer-Policy':'no-referrer'};
const reply=(data,status=200)=>Response.json(data,{status,headers:common});
const fail=(code,error)=>reply({error},code);
const digest=data=>createHash('sha256').update(data).digest('hex');
const isID=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const field=(s,l)=>typeof s==='string'&&s.trim().length>0&&s.length<=l&&!/[\x00-\x1f]/.test(s);
function readKey(spki){
 if(typeof spki!=='string'||spki.length>180)throw Error();
 const key=createPublicKey({key:Buffer.from(spki,'base64'),format:'der',type:'spki'});
 if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error();
 return key;
}
async function bounded(req,limit){
 if(Number(req.headers.get('content-length'))>limit)return null;
 const buffers=[];let total=0;
 if(req.body)for await(const chunk of req.body){
   total+=chunk.length;
   if(total>limit)return null;
   buffers.push(chunk);
 }
 return Buffer.concat(buffers,total);
}
async function transaction(fn){
 const client=await db.connect();
 try{await client.query('BEGIN');const result=await fn(client);await client.query('COMMIT');return result}
 catch(e){await client.query('ROLLBACK');throw e}
 finally{client.release()}
}
async function activate(x){
 const code=typeof x.code==='string'?x.code.toUpperCase().replace(/[\s-]/g,''):'';
 if(!/^[A-Z0-9]{16,64}$/.test(code)||!field(x.name,50))return fail(400,'Dati di attivazione incompleti.');
 let pub;
 try{pub=readKey(x.key).export({format:'der',type:'spki'}).toString('base64')}
 catch{return fail(400,'Dispositivo non riconosciuto.')}
 return transaction(async c=>{
   const issued=await c.query('DELETE FROM duello_invites WHERE digest=$1 AND expires_at>now() RETURNING issuer',[digest(code)]);
   if(!issued.rowCount)return fail(403,'Codice errato, già usato o scaduto.');
   const device=await c.query('INSERT INTO duello_devices(name,public_key) VALUES($1,$2) RETURNING id',[x.name.trim(),pub]);
   return reply(device.rows[0],201);
 });
}
async function handle(req){
 const action=new URL(req.url).pathname.replace(/^\/+|\/+$/g,'');
 const from=req.headers.get('Origin');
 if(from&&from!==origin)return fail(403,'Origine non abilitata.');
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:common});
 if(req.method==='GET'){
  if(action==='list'){
    const {rows}=await db.query('SELECT id,title,entries,bytes,created_at FROM duello_tournaments ORDER BY created_at DESC LIMIT 1000');
    return reply({items:rows});
  }
  if(action.startsWith('get/')&&isID(action.slice(4))){
    const {rows}=await db.query('SELECT pack FROM duello_tournaments WHERE id=$1',[action.slice(4)]);
    if(!rows.length)return fail(404,'Torneo non disponibile.');
    return new Response(gunzipSync(rows[0].pack),{headers:{...common,'Content-Type':'application/json; charset=utf-8'}});
  }
  return fail(404,'Percorso non disponibile.');
 }
 if(req.method!=='POST'||!['activate','publish','status','unpublish','pair','revoke'].includes(action))return fail(405,'Operazione non disponibile.');
 if(!/^application\/json(?:$|;)/i.test(req.headers.get('Content-Type')||''))return fail(415,'Serve un file JSON.');
 const id=req.headers.get('x-device'),tm=req.headers.get('x-time'),nonce=req.headers.get('x-nonce'),sig=req.headers.get('x-signature');
 const denial=()=>fail(401,'Dispositivo non abilitato. Attivalo per pubblicare.');
 let device;
 if(action!=='activate'){
   if(!uuid(id)||!uuid(nonce)||!/^\d{13}$/.test(tm||'')||!sig||sig.length>100)return denial();
   if(Math.abs(Date.now()-Number(tm))>300000)return fail(400,'Controlla data e ora del dispositivo e riprova.');
   device=(await db.query('SELECT public_key FROM duello_devices WHERE id=$1 AND revoked_at IS NULL',[id])).rows[0];
   if(!device)return denial();
 }
 const bytes=await bounded(req,action==='publish'?52428800:2048);
 if(!bytes)return fail(413,'Il torneo è troppo grande.');
 if(action!=='activate'){
   const signed=['duello-v1',action,id,tm,nonce,digest(bytes)].join('\n');
   let ok=false;
   try{ok=verify('sha256',Buffer.from(signed),{key:readKey(device.public_key),dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64'))}catch{}
   if(!ok)return denial();
   const fresh=await db.query('INSERT INTO duello_nonces(nonce) VALUES($1) ON CONFLICT DO NOTHING',[nonce]);
   if(!fresh.rowCount)return fail(409,'Richiesta già ricevuta.');
   await db.query("DELETE FROM duello_nonces WHERE used_at < now() - interval '12 minutes'");
 }
 let input;
 try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!input||typeof input!=='object')throw Error()}
 catch{return fail(400,'JSON non valido.')}
 if(action==='activate')return activate(input);
 if(action==='status'){
  const {rows}=await db.query('SELECT id,name,created_at FROM duello_devices WHERE revoked_at IS NULL ORDER BY created_at');
  return reply({id,devices:rows});
 }
 if(action==='pair'){
   const code=randomBytes(10).toString('hex').toUpperCase();
   await transaction(async c=>{
     await c.query('DELETE FROM duello_invites WHERE issuer=$1 OR expires_at<now()',[id]);
     await c.query("INSERT INTO duello_invites(digest,expires_at,issuer) SELECT $1,now()+interval '10 minutes',id FROM duello_devices WHERE id=$2 AND revoked_at IS NULL",[digest(code),id]);
   });
   return reply({code});
 }
 if(action==='revoke'){
   if(!uuid(input.id)||input.id===id)return fail(400,'Puoi revocare solo un altro dispositivo.');
   return transaction(async c=>{
     await c.query('SELECT pg_advisory_xact_lock(7101)');
     const active=await c.query('SELECT id FROM duello_devices WHERE id=$1 AND revoked_at IS NULL',[id]);
     if(!active.rowCount)return denial();
     await c.query('UPDATE duello_devices SET revoked_at=now() WHERE id=$1 AND revoked_at IS NULL',[input.id]);
     await c.query('DELETE FROM duello_invites WHERE issuer=$1',[input.id]);
     return reply({ok:true});
   });
 }
 if(action==='unpublish'){
   if(!isID(input.id))return fail(400,'Torneo non valido.');
   await db.query('DELETE FROM duello_tournaments WHERE id=$1',[input.id]);
   return reply({ok:true});
 }
 let pack;
 try{pack=globalThis.Packs.validate(input);if(!field(pack.title,95)||pack.entries.some(e=>!field(e.name,80)))throw Error()}
 catch{return fail(400,'Formato del torneo non valido. Controlla nomi e immagini.')}
 const raw=Buffer.from(JSON.stringify(pack));
 if(raw.length>52428800)return fail(413,'Il torneo supera i 50 MB.');
 const hash=digest(raw);
 const compressed=gzipSync(raw,{level:1});
 return transaction(async c=>{
   await c.query('SELECT pg_advisory_xact_lock(7102)');
   const same=await c.query('SELECT id FROM duello_tournaments WHERE id=$1',[hash]);
   if(same.rowCount)return reply({id:hash,existing:true});
   const usage=await c.query('SELECT count(*)::int AS count,coalesce(sum(octet_length(pack)),0)::int AS size FROM duello_tournaments');
   if(usage.rows[0].count>=1000||usage.rows[0].size+compressed.length>400*1024*1024)return fail(507,'Raccolta piena. Ritira un torneo per liberare spazio.');
   await c.query('INSERT INTO duello_tournaments(id,title,entries,bytes,pack) VALUES($1,$2,$3,$4,$5)',[hash,pack.title,pack.entries.length,raw.length,compressed]);
   return reply({id:hash,existing:false},201);
 });
}
export default {async fetch(req){try{return await handle(req)}catch{return fail(503,'Raccolta momentaneamente non disponibile. Riprova tra poco.')}}};

