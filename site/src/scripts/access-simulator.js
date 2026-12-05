import {defaultState,evaluate,sources,services,targets,labels} from "../lib/access-simulator.mjs";
import {renderResult} from "../lib/simulator-view.mjs";
for(const root of document.querySelectorAll("[data-access-simulator]")){
 const mode=root.dataset.mode,base=root.dataset.base,model=JSON.parse(root.querySelector("[data-sim-model]").textContent);
 const result=root.querySelector("[data-sim-result]"),live=root.querySelector("[data-sim-live]");
 const controls=Object.fromEntries([...root.querySelectorAll("[data-sim-control]")].map(el=>[el.dataset.simControl,el]));
 const buttons=Object.fromEntries([...root.querySelectorAll("[data-sim-action]")].map(el=>[el.dataset.simAction,el]));
 let state=defaultState(mode),outcome=evaluate(mode,model,state),current=0,timer=null,observer=null;
 function stop(){if(timer!==null)clearInterval(timer);timer=null;root.classList.remove("sim-playing");buttons.play.textContent="Play";buttons.play.setAttribute("aria-pressed","false");}
 function controlsFromState(){
  if(controls.service){controls.service.replaceChildren(...targets[state.target].services.map(id=>{const el=document.createElement("option");el.value=id;el.textContent=services[id].label+" · "+services[id].port;return el;}));}
  for(const [key,el] of Object.entries(controls))el.value=typeof state[key]==="boolean"?(state[key]?"on":"off"):state[key];
  controls.vpn.disabled=!sources[state.source].remote;
  controls.vpn.querySelector('option[value="office"]').disabled=!controls.vpn.disabled;
  if(controls.vpn.disabled)controls.vpn.value="office";
  root.querySelector("[data-sim-vpn-note]").textContent=controls.vpn.disabled?"Not required in the office":"Registered peer assumed";
  if(controls.folder)controls.folder.disabled=state.action!=="folder";
 }
 function draw(){
  const canvas=result.querySelector("[data-sim-canvas]"),svg=canvas?.querySelector("[data-sim-lines]"),data=result.querySelector("[data-sim-edges]");
  if(!canvas||!svg||!data)return;
  svg.replaceChildren();if(innerWidth<760)return;
  const box=canvas.getBoundingClientRect();if(!box.width||!box.height)return;
  svg.setAttribute("viewBox","0 0 "+box.width+" "+box.height);
  const edges=JSON.parse(data.textContent);const ns="http://www.w3.org/2000/svg";
  for(const edge of edges.sort((a,b)=>Number(a.active)-Number(b.active))){
   const a=canvas.querySelector('[data-sim-node="'+edge.a+'"]'),b=canvas.querySelector('[data-sim-node="'+edge.b+'"]');if(!a||!b)continue;
   const x=a.getBoundingClientRect(),y=b.getBoundingClientRect(),ax=x.left+x.width/2-box.left,ay=x.top+x.height/2-box.top,bx=y.left+y.width/2-box.left,by=y.top+y.height/2-box.top;
   const path=document.createElementNS(ns,"path");const horizontal=Math.abs(ay-by)<24;
   const mid=(ay+by)/2;
   path.setAttribute("d",horizontal?"M "+ax+" "+ay+" L "+bx+" "+by:"M "+ax+" "+ay+" L "+ax+" "+mid+" L "+bx+" "+mid+" L "+bx+" "+by);
   path.setAttribute("class","sim-edge "+edge.k+(edge.active?" selected":"")+(edge.status==="blocked"?" denied":""));
   if(edge.active&&outcome.steps[current]&&[edge.a,edge.b].includes(outcome.steps[current].node))path.classList.add("current");
   svg.append(path);
  }
 }
 function watchMap(){observer?.disconnect();const canvas=result.querySelector("[data-sim-canvas]");if(canvas&&typeof ResizeObserver!=="undefined"){observer=new ResizeObserver(draw);observer.observe(canvas);}draw();}
 function stepUpdate(){
  const step=outcome.steps[current];if(!step)return;
  result.querySelector("[data-sim-step-count]").textContent="Step "+(current+1)+" of "+outcome.steps.length;
  result.querySelector("[data-sim-step-title]").textContent=step.title;
  result.querySelector("[data-sim-step-copy]").textContent=step.text;
  for(const el of result.querySelectorAll("[data-sim-node]"))el.classList.toggle("sim-current",el.dataset.simNode===step.node);
  buttons.back.disabled=current===0;buttons.next.disabled=current>=outcome.steps.length-1;
  live.textContent=labels[outcome.status]+" · Step "+(current+1)+" of "+outcome.steps.length;
  draw();
 }
 function run(focusFolder){stop();current=0;outcome=evaluate(mode,model,state);result.innerHTML=renderResult(mode,model,state,outcome,base);controlsFromState();watchMap();stepUpdate();if(focusFolder)result.querySelector('[data-sim-folder="'+focusFolder+'"]')?.focus();}
 root.addEventListener("change",event=>{
  const el=event.target.closest("[data-sim-control]");if(!el)return;const key=el.dataset.simControl;
  state[key]=key==="vpn"||key==="dc1"?el.value==="on":el.value;
  if(key==="target"&&!targets[state.target].services.includes(state.service))state.service=targets[state.target].services[0];
  run();
 });
 root.addEventListener("click",event=>{
  const folder=event.target.closest("[data-sim-folder]");if(folder){state.folder=folder.dataset.simFolder;state.action="folder";run(state.folder);return;}
  const action=event.target.closest("[data-sim-action]")?.dataset.simAction;if(!action)return;
  if(action==="test"){run();return;}
  if(action==="reset"){state=defaultState(mode);run();return;}
  if(action==="play"){if(timer!==null){stop();return;}if(current>=outcome.steps.length-1)current=0;stepUpdate();root.classList.add("sim-playing");buttons.play.textContent="Pause";buttons.play.setAttribute("aria-pressed","true");timer=setInterval(()=>{if(current<outcome.steps.length-1){current++;stepUpdate();}if(current>=outcome.steps.length-1)stop();},2300);return;}
  stop();current=Math.max(0,Math.min(outcome.steps.length-1,current+(action==="next"?1:-1)));stepUpdate();
 });
 controlsFromState();watchMap();stepUpdate();
}
