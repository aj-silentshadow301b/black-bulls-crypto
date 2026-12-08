import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../static/js/sound_engine.js',import.meta.url),'utf8');
function setup({fail=false,storage=new Map()}={}){
    const audio=new EventTarget();Object.assign(audio,{currentTime:0,duration:564,paused:true,playCalls:0,async play(){this.playCalls++;if(fail)throw Error('blocked');this.paused=false;},pause(){this.paused=true;}});
    const window=new EventTarget();window.AudioContext=class{async resume(){} async suspend(){}};
    const document=new EventTarget();document.createElement=()=>audio;document.body={appendChild(){}};
    vm.runInNewContext(source,{window,document,Event,console,sessionStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)}});
    return {engine:window.soundEngine,audio,window,document,storage};
}

test('first visit is silent; explicit toggle starts, pauses and resumes a looping recording',async()=>{
    const {engine,audio,storage}=setup();assert.equal(engine.isMuted,true);assert.equal(audio.playCalls,0);assert.equal(audio.preload,'none');assert.equal(audio.loop,true);
    await engine.toggleMute();assert.equal(engine.isMuted,false);assert.equal(audio.paused,false);assert.equal(storage.get('grimoire-sound-enabled'),'true');
    audio.currentTime=12;await engine.toggleMute();assert.equal(engine.isMuted,true);assert.equal(audio.paused,true);assert.equal(storage.get('grimoire-sound-enabled'),'false');
    await engine.toggleMute();assert.equal(audio.currentTime,12);assert.equal(audio.paused,false);
});
test('enabled sound resumes its saved position on a new page and stops persisting after OFF',async()=>{
    const first=setup();await first.engine.toggleMute();first.audio.dispatchEvent(new Event('loadedmetadata'));first.audio.currentTime=37;
    first.window.dispatchEvent(new Event('pagehide'));assert.equal(first.audio.paused,true);
    const next=setup({storage:first.storage});await next.engine.pendingPlayback;
    next.audio.dispatchEvent(new Event('loadedmetadata'));assert.equal(next.audio.currentTime,37);assert.equal(next.audio.paused,false);assert.equal(next.engine.isMuted,false);
    await next.engine.toggleMute();const off=setup({storage:first.storage});assert.equal(off.audio.playCalls,0);assert.equal(off.engine.isMuted,true);
});
test('time updates save progress and back navigation restarts enabled audio',async()=>{
    const {engine,audio,window,storage}=setup();await engine.toggleMute();audio.dispatchEvent(new Event('loadedmetadata'));audio.currentTime=60;
    audio.dispatchEvent(new Event('timeupdate'));assert.equal(storage.get('asta-speech-position'),'60');
    window.dispatchEvent(new Event('pagehide'));window.dispatchEvent(new Event('pageshow'));await engine.pendingPlayback;assert.equal(audio.paused,false);
});
test('autoplay rejection preserves the ON preference and retries on interaction',async()=>{
    const storage=new Map([['grimoire-sound-enabled','true']]);const {engine,audio,document}=setup({fail:true,storage});
    await assert.rejects(engine.pendingPlayback);assert.equal(engine.isMuted,true);assert.equal(audio.paused,true);assert.equal(engine.wantsSound,true);
    audio.play=async function(){this.paused=false;};document.dispatchEvent(new Event('pointerdown'));await engine.pendingPlayback;assert.equal(audio.paused,false);assert.equal(engine.isMuted,false);
});

test('Back history respects OFF selected on a later page',async()=>{
    const first=setup();await first.engine.toggleMute();first.window.dispatchEvent(new Event('pagehide'));
    const next=setup({storage:first.storage});await next.engine.pendingPlayback;await next.engine.toggleMute();
    first.window.dispatchEvent(new Event('pageshow'));assert.equal(first.audio.paused,true);assert.equal(first.engine.isMuted,true);assert.equal(first.engine.wantsSound,false);
});

test('early timeupdate cannot erase the saved position before metadata restores it',async()=>{
    const storage=new Map([['grimoire-sound-enabled','true'],['asta-speech-position','125']]);
    const {engine,audio,window}=setup({storage});await engine.pendingPlayback;
    audio.dispatchEvent(new Event('timeupdate'));window.dispatchEvent(new Event('pagehide'));
    assert.equal(storage.get('asta-speech-position'),'125');
    audio.dispatchEvent(new Event('loadedmetadata'));assert.equal(audio.currentTime,125);
    audio.currentTime=130;audio.dispatchEvent(new Event('timeupdate'));assert.equal(storage.get('asta-speech-position'),'130');
});
