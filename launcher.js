import {spawn} from 'node:child_process';
const url='http://127.0.0.1:4173/';
async function ready(){
 try {
  const r=await fetch(url,{signal:AbortSignal.timeout(1500),redirect:'error'});
  return r.ok && (await r.text()).includes('<title>Belt Weigher Digital Twin</title>');
 } catch {return false}
}
if(!await ready()){
 console.log('Gardez cette fenetre ouverte pendant la simulation. Ctrl+C pour quitter.');
 await import('./server.js');
 if(!await ready())throw new Error('Serveur inaccessible sur le port 4173.');
}
spawn('explorer.exe',[url],{stdio:'ignore'}).unref();
