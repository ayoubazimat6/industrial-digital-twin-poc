// Run with Playwright Core from a separate QA directory while the local server is active.
const {chromium}=require('playwright-core'), assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:1920,height:1080}}),errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 await p.goto('http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>window.__twin?.scene);
 await p.waitForTimeout(1000);
 await p.screenshot({path:'overview.png'});
 const tags=await p.evaluate(()=>Object.keys(__twin.scene.parts));
 assert.equal(tags.length,15);
 for(const tag of tags){
  const matches=await p.evaluate(tag=>{
   document.querySelector('#pid [data-tag="'+tag+'"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));
   return [__twin.store.state.sel,__twin.scene.selected,document.querySelector('#pid .sel')?.dataset.tag,document.querySelector('.fn.sel')?.dataset.id,document.querySelector('#pInsp .bigtag')?.innerText];
  },tag);
  assert.deepEqual(matches,Array(5).fill(tag));
 }
 console.log('15 tags matched across schematic, selection, scene, graph and register');
 await p.locator('#pid [data-tag="WE-101B"]').first().dispatchEvent('click');
 assert.ok(await p.locator('#eqs [data-eq="cell"].rel').count());
 assert.ok(await p.locator('#trends [data-chart="cells"].rel').count());
 await p.click('#pKG [data-max]');
 await p.waitForTimeout(1400);
 await p.screenshot({path:'near.png'});
 await p.locator('.fn[data-id="JB-101"] .body').click({force:true});
 await p.waitForTimeout(800);
 assert.equal(await p.evaluate(()=>__twin.scene.selected),'JB-101');
 assert.ok(await p.locator('.fg-props').isVisible());
 await p.click('[data-kg="graph"]');await p.waitForTimeout(2600);
 await p.screenshot({path:'network.png'});
 console.log('graph',await p.evaluate(()=>{
  const n=[...document.querySelectorAll('.fn .body')].map(x=>x.getBoundingClientRect());let overlaps=0;
  n.forEach((a,i)=>n.slice(i+1).forEach(b=>{if(Math.hypot(a.x+a.width/2-b.x-b.width/2,a.y+a.height/2-b.y-b.height/2)<(a.width+b.width)/2)overlaps++}));
  return [n.length,overlaps,document.querySelectorAll('.fe.readable').length]
 }));
 await p.keyboard.press('Escape');
 for(const nav of ['eq','diag','instr','drawing','trends','reports','engineering']){
  await p.click('#nav [data-nav="'+nav+'"]');
  if(nav==='eq'){console.log('Math',await p.locator('.katex').count());assert.equal(await p.locator('.katex-error').count(),0)}
 }
 await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(500);
 await p.screenshot({path:'compact.png'});
 await p.click('#playFilm');await p.waitForSelector('#film');
 await p.waitForTimeout(750);
 await p.keyboard.press('Space');
 await p.waitForTimeout(150);
 console.log('Film control',await p.locator('#play').innerText());
 await p.keyboard.press('Escape');await p.waitForSelector('#playFilm');
 assert.deepEqual(errors,[]);
 console.log('Browser verification complete');
 } finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
