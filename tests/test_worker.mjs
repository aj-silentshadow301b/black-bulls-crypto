import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import worker from '../cloudflare/_worker.js';
const secret='test-only-store-secret';
test('private account bridge rejects unsigned and expired calls',async()=>{
    const env={ACCOUNT_STORE_SECRET:secret,ACCOUNTS:{}};
    let r=await worker.fetch(new Request('https://lab.example/_account_store',{method:'POST',body:'{}'}),env);
    assert.equal(r.status,403);
    const body=JSON.stringify({action:'get_id',id:'test',ts:1});
    const key=await webcrypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const signature=Buffer.from(await webcrypto.subtle.sign('HMAC',key,new TextEncoder().encode(body))).toString('hex');
    r=await worker.fetch(new Request('https://lab.example/_account_store',{method:'POST',body,headers:{'X-Lab-Signature':signature}}),env);
    assert.equal(r.status,403);
});
test('private bridge verifies signature and returns only selected account state',async()=>{
    const row={id:'a',username:'Knight',state:'{"current_chapter":2}',version:1};
    const db={prepare(sql){assert.match(sql,/SELECT id,username,state,version/);return {bind(id){assert.equal(id,'a');return {async first(){return row;}};}};}};
    const body=JSON.stringify({action:'get_id',id:'a',ts:Math.floor(Date.now()/1000)});
    const key=await webcrypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const signature=Buffer.from(await webcrypto.subtle.sign('HMAC',key,new TextEncoder().encode(body))).toString('hex');
    const r=await worker.fetch(new Request('https://lab.example/_account_store',{method:'POST',body,headers:{'X-Lab-Signature':signature}}),{ACCOUNT_STORE_SECRET:secret,ACCOUNTS:db});
    assert.equal(r.status,200);const result=await r.json();assert.equal(result.account.state.current_chapter,2);assert.equal(result.account.password_hash,undefined);
});
test('asset allowlist includes dashboard artwork and excludes author data',async()=>{
    const env={ASSETS:{fetch:async()=>new Response('image')}};
    assert.equal((await worker.fetch(new Request('https://lab.example/static/img/blackbulls-dashboard.jpg'),env)).status,200);
    assert.equal((await worker.fetch(new Request('https://lab.example/data/challenges.json'),env)).status,404);
    assert.equal((await worker.fetch(new Request('https://lab.example/admin'),env)).status,404);
});
