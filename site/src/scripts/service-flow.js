// Progressive enhancement: all steps remain readable without JavaScript.
for (const flow of document.querySelectorAll("[data-service-flow]")) {
 const steps=[...flow.querySelectorAll("[data-flow-step]")], controls=flow.querySelector("[data-flow-controls]"), label=flow.querySelector("[data-flow-position]");
 if(!steps.length||!controls||!label)continue;
 let current=0,timer=null;
 const back=controls.querySelector('[data-flow-action="back"]'),next=controls.querySelector('[data-flow-action="next"]'),play=controls.querySelector('[data-flow-action="play"]');
 function render(){steps.forEach((s,i)=>{s.classList.toggle("current",i===current);s.classList.toggle("complete",i<current);if(i===current)s.setAttribute("aria-current","step");else s.removeAttribute("aria-current");});label.textContent="Step "+(current+1)+" of "+steps.length;back.disabled=current===0;next.disabled=current===steps.length-1;}
 function stop(){if(timer!==null)clearInterval(timer);timer=null;play.textContent="Play";play.setAttribute("aria-pressed","false");}
 controls.hidden=false;flow.classList.add("enhanced");render();play.setAttribute("aria-pressed","false");
 controls.addEventListener("click",event=>{const action=event.target.closest("[data-flow-action]")?.dataset.flowAction;if(!action)return;
   if(action==="play"){if(timer!==null){stop();return;}if(current===steps.length-1)current=0;render();play.textContent="Pause";play.setAttribute("aria-pressed","true");timer=setInterval(()=>{if(current<steps.length-1){current++;render();}if(current===steps.length-1)stop();},2200);return;}
   stop();if(action==="back")current=Math.max(0,current-1);if(action==="next")current=Math.min(steps.length-1,current+1);if(action==="reset")current=0;render();
 });
 const parent=flow.closest("details");if(parent)parent.addEventListener("toggle",()=>{if(!parent.open)stop();});
}
