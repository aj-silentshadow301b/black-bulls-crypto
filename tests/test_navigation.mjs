import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../static/js/main.js',import.meta.url),'utf8');
function setup({ok=true}={}){
    const navigation=new EventTarget();const window={navigation,matchMedia:()=>({matches:false})};
    const document=new EventTarget();const audio={currentTime:125,paused:false};const status={textContent:''};
    const main={prepend(){}};let replacements=0,requests=0;
    const container={replaceWith(){replacements++;}};
    document.body={className:'',classList:{add(){}}};document.title='Old';
    document.getElementById=id=>id==='lab-link-status'?status:id==='main-content'?main:null;
    document.querySelector=selector=>selector==='.app-container'?container:selector==='audio'?audio:null;
    document.querySelectorAll=()=>[];document.importNode=node=>node;
    document.createElement=()=>({setAttribute(){},appendChild(){}});
    class DOMParser{parseFromString(){return {querySelector:()=>({}),getElementById:()=>({}),body:{className:'chapter-page'},title:'Chapter 1',querySelectorAll:()=>[]};}}
    vm.runInNewContext(source,{window,document,DOMParser,URL,AbortSignal,location:{origin:'https://lab.example'},history:{replaceState(){}},fetch:async()=>{requests++;return {ok,url:'https://lab.example/chapter/1',async text(){return '<html></html>';}};},clearInterval,console});
    async function navigate(url,overrides={}){
        const event=new Event('navigate');let handler;
        Object.assign(event,{destination:{url},canIntercept:true,signal:new AbortController().signal,intercept:options=>{handler=options.handler;},...overrides});
        navigation.dispatchEvent(event);if(handler)await handler();return Boolean(handler);
    }
    return {window,document,audio,status,navigate,get replacements(){return replacements;},get requests(){return requests;}};
}
test('section navigation replaces content and initializes controls while preserving the audio node',async()=>{
    const env=setup();let initialized=0,cleaned=0;
    env.window.onGrimoirePage(()=>{initialized++;return()=>cleaned++;});
    env.document.dispatchEvent(new Event('DOMContentLoaded'));
    await env.navigate('https://lab.example/chapter/1');
    assert.equal(env.replacements,1);assert.equal(env.document.title,'Chapter 1');assert.equal(initialized,2);assert.equal(cleaned,1);
    assert.equal(env.document.querySelector('audio'),env.audio);assert.equal(env.audio.currentTime,125);assert.equal(env.audio.paused,false);
});
test('failed section requests keep the current content and audio playing',async()=>{
    const env=setup({ok:false});await env.navigate('https://lab.example/chapter/1');
    assert.equal(env.replacements,0);assert.equal(env.audio.paused,false);assert.match(env.status.textContent,/UNAVAILABLE/);
});
test('external links, API calls, downloads, anchors and reloads retain native behavior',async()=>{
    const env=setup();
    assert.equal(await env.navigate('https://other.example/'),false);
    assert.equal(await env.navigate('https://lab.example/api/submit'),false);
    assert.equal(await env.navigate('https://lab.example/chapter/1',{downloadRequest:'chapter.html'}),false);
    assert.equal(await env.navigate('https://lab.example/chapter/1#clue',{hashChange:true}),false);
    assert.equal(await env.navigate('https://lab.example/chapter/1',{navigationType:'reload'}),false);
    assert.equal(env.requests,0);
});
