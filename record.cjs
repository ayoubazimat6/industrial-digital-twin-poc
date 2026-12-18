// Run from Twin with playwright-core and FFmpeg installed (see README).
const {chromium}=require('playwright-core');
const fs=require('node:fs'),{spawn}=require('node:child_process'),{once}=require('node:events');
const preview=process.argv.includes('--preview');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 page.on('pageerror',e=>console.error(e.message));
 page.on('requestfailed',req=>console.log(req.url().slice(0,110)));
 await page.goto('http://127.0.0.1:4173/?film&capture',{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(()=>typeof window.renderFrame==='function',null,{timeout:60000});
 const exe=process.env.FFMPEG||'ffmpeg';
 let enc,done;
 if(!preview){
 enc=spawn(exe,['-loglevel','error','-y','-f','image2pipe','-r','30','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','Belt-Weigher-60s.mp4'],{stdio:['pipe','inherit','inherit']});
 done=once(enc,'close');
 }
 const frames=preview?[0,120,236,318,444,538,660,816,990,1280,1530,1665,1770]:Array.from({length:1800},(_,i)=>i);
 const start=Date.now();
 for(const f of frames){
  const jpeg=Buffer.from(await page.evaluate(i=>window.renderFrame(i),f),'base64');
  if(preview)fs.writeFileSync('frame'+f+'.jpg',jpeg);
  else if(!enc.stdin.write(jpeg))await once(enc.stdin,'drain');
  if(f%90===0)console.log(f,Math.round((Date.now()-start)/1000)+' s');
 }
 if(enc){enc.stdin.end();if((await done)[0])throw Error('Encoding failed')}
 console.log('Completed',frames.length,'frames');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
