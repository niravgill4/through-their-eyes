import { open } from '../tests/render/harness.mjs'; const g=await open({quality:'low',w:1280,h:720,out:process.env.S+'/v'});
await g.shot('title'); await g.ev(()=>{game.settings.hints=false; game.begin('new'); game.run(.5);}); await g.shot('start'); await g.ev(()=>{game.post.opts.animal=0;}); await g.shot('starth');
await g.ev(()=>{game.dog.x=0.6;game.dog.z=12.5;game.dog.yaw=Math.PI;game.run(.2);}); await g.shot('yard'); console.log(g.errors); await g.close();
