import {createHandler} from './api/checkin.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_test',SCANNER_PASSCODE:'event-staff-test'};
const time='2027-01-02T04:32:05Z';
function setup(){
  let guest={name:'Guest',checked_in:false,checkin_time:null};
  let writes=0,calls=0;
  const handler=createHandler(env,async(target,options)=>{
    calls++;
    const params=new URL(target).searchParams;
    assert.equal(options.headers.apikey,env.SUPABASE_SECRET_KEY);
    assert.equal(params.get('select'),'name,checked_in,checkin_time');
    if(params.get('limit')==='0')return Response.json([]);
    if(params.get('checkin_code')!=='eq.ABC234')return Response.json([]);
    if(options.method==='PATCH'){
      assert.equal(params.get('checked_in'),'eq.false');
      assert.deepEqual(JSON.parse(options.body),{checked_in:true,checkin_time:'now'});
      if(guest.checked_in)return Response.json([]);
      writes++;
      guest={...guest,checked_in:true,checkin_time:time};
    }
    return Response.json([guest]);
  });
  async function post(code,pass=env.SCANNER_PASSCODE){
    const res={setHeader(){},writeHead(status){this.status=status;},end(body){this.data=JSON.parse(body);}};
    await handler({method:'POST',headers:{'x-staff-passcode':pass},body:code?{action:'scan',code}:{action:'unlock'}},res);
    return {http:res.status,...res.data};
  }
  return {post,writes:()=>writes,calls:()=>calls};
}
test('password required for both unlock and scans',async()=>{
  const s=setup();
  assert.equal((await s.post(null,'wrong')).http,401);
  assert.equal((await s.post('ABC234','')).http,401);
  assert.equal(s.calls(),0);
  assert.equal((await s.post()).status,'ready');
  assert.equal(s.writes(),0);
});
test('concurrent duplicate attempts admit once and keep original timestamp',async()=>{
  const s=setup();
  const results=await Promise.all([s.post('abc234'),s.post('ABC234')]);
  assert.deepEqual(results.map(r=>r.status).sort(),['admitted','duplicate']);
  assert(results.every(r=>r.time===time && r.name==='Guest'));
  assert.equal(s.writes(),1);
});
test('malformed and unknown tickets do not check in anyone',async()=>{
  const s=setup();
  assert.equal((await s.post('https://example.org')).http,400);
  assert.equal(s.calls(),0);
  assert.equal((await s.post('ZZZZZZ')).status,'invalid');
  assert.equal(s.writes(),0);
});
