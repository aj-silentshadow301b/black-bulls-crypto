import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../static/js/sound_engine.js',import.meta.url),'utf8');
function setup(fail=false){
    const audio=new EventTarget();Object.assign(audio,{currentTime:0,paused:true,playCalls:0,async play(){this.playCalls++;if(fail)throw Error('blocked');this.paused=false;},pause(){this.paused=true;}});
    const window=new EventTarget();window.AudioContext=class{async resume(){} async suspend(){}};
    vm.runInNewContext(source,{window,document:{createElement(){return audio;},body:{appendChild(){}}},Event,console,sessionStorage:{getItem(){return null;},setItem(){}}});
    return {engine:window.soundEngine,audio};
}
test('speech requires explicit start and pauses/resumes through the toggle',async()=>{
    const {engine,audio}=setup();assert.equal(engine.isMuted,true);assert.equal(audio.playCalls,0);assert.equal(audio.preload,'none');
    await engine.toggleMute();assert.equal(engine.isMuted,false);assert.equal(audio.paused,false);
    audio.currentTime=12;await engine.toggleMute();assert.equal(engine.isMuted,true);assert.equal(audio.paused,true);
    await engine.toggleMute();assert.equal(audio.currentTime,12);assert.equal(audio.paused,false);
    audio.dispatchEvent(new Event('ended'));assert.equal(engine.isMuted,true);assert.equal(audio.currentTime,0);
});
test('playback rejection leaves the player off',async()=>{
    const {engine,audio}=setup(true);await assert.rejects(()=>engine.toggleMute());assert.equal(engine.isMuted,true);assert.equal(audio.paused,true);
});
