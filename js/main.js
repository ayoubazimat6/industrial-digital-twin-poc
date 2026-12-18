if(new URLSearchParams(location.search).has('film') || location.hash==='#present'){
 import('./film.js').catch(error=>{
  const message=document.createElement('p');
  message.style.cssText='position:fixed;inset:0;z-index:999;background:#07111f;padding:10%';
  message.textContent='Presentation unavailable. Check WebGL and the Three.js connection. '+error.message;
  document.body.append(message);
 });
}else import('./app.js');
