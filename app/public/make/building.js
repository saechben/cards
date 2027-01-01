import {de} from './locale.js?v=1'

// Decorative only. A complete, still illustration is the default when motion is reduced.
const courier='<img class="buildingPost" alt="" width="360" height="360" src="/media/barn-owl.webp">'

// Estimate the total wait. The writer has an eight-minute budget (engine.js),
// but we don't get progress or a completion time from the server.
const estimateMs=edit=>(edit?5:6)*60000
const writingMs=8*60000
// Illustrative captions, never a transcript or a claim that the writer has
// reported a step. Keep them independent of photos, occasions and card style.
const making=de?[
 'Wir denken über deine Geschichte nach…','Wir suchen einen schönen Einstieg…',
 'Wir skizzieren das Design…','Wir wählen die Farben…',
 'Wir gestalten die Vorderseite…','Wir suchen die passende Schrift…',
 'Wir schreiben die ersten Zeilen…','Wir feilen am Ton…',
 'Wir suchen die richtigen Worte…','Wir schreiben den letzten Satz…',
 'Wir gestalten die Seiten…','Wir planen, wie sich die Karte öffnet…',
 'Wir bringen Bewegung ins Spiel…','Wir setzen die Karte zusammen…',
 'Wir feilen an den Details…','Wir bereiten die Vorschau vor…'
]:[
 'Thinking about your story…','Finding a place to begin…',
 'Sketching the design…','Choosing the colours…',
 'Creating the cover…','Picking the lettering…',
 'Writing the opening lines…','Finding the right tone…',
 'Putting your story into words…','Writing the closing line…',
 'Laying out the card…','Imagining how it opens…',
 'Bringing the details to life…','Putting the pieces together…',
 'Adding the finishing touches…','Preparing the preview…'
]
const updating=de?[
 'Wir lesen deinen Änderungswunsch…','Wir schauen uns die Karte an…',
 'Wir arbeiten an deiner Änderung…','Wir stimmen die Details ab…',
 'Wir setzen die Karte zusammen…','Wir bereiten die neue Vorschau vor…'
]:[
 'Reading your request…','Looking over your card…',
 'Working on your changes…','Fine-tuning the details…',
 'Putting the card together…','Preparing the updated preview…'
]
const waiting=de?'Wir warten auf die Vorschau…':'Waiting for the preview…'
const label=de?'Geschätzter Fortschritt':'Estimated progress'
function safeStart(start,now){
 return Number.isSafeInteger(start)&&start>0&&start<=now?start:null
}
function progress(elapsed,edit){
 if(elapsed===null)return {message:waiting,percent:null}
 const target=estimateMs(edit),steps=edit?updating:making
 const fraction=Math.max(0,elapsed)/target
 const message=steps[Math.floor(fraction*steps.length)]??waiting
 // Ease off at the estimate. A completed preview is the only finish signal.
 const percent=fraction<1?3+87*(1-(1-fraction)**1.25):
  90+6*Math.min(1,(elapsed-target)/(writingMs-target))
 return {message,percent:Math.round(percent*10)/10}
}
export function progressBar(edit,startedAt){
 const now=Date.now(),start=safeStart(startedAt,now)
 const {message,percent}=progress(start?now-start:null,edit)
 const value=percent===null?'':' aria-valuenow="'+Math.floor(percent)+'"'
 return '<dm-build-progress data-start="'+(start??'')+'"'+(edit?' data-edit':'')+'>'+
  '<span class="buildingStage"><span>'+message+'</span></span>'+
  '<span class="buildingTrack" role="progressbar" aria-label="'+label+'" title="'+label+'"'+value+'>'+
  '<span class="buildingFill" style="width:'+(percent??25)+'%"><svg viewBox="0 0 36 34" aria-hidden="true"><use href="#heart"/></svg></span>'+
  '</span></dm-build-progress>'
}

if(globalThis.customElements&&!customElements.get('dm-build-progress')){
 customElements.define('dm-build-progress',class extends HTMLElement{
  connectedCallback(){
   const start=Number(this.dataset.start),edit=this.dataset.edit!==undefined
   if(!start)return
   const stage=this.querySelector('.buildingStage'),track=this.querySelector('.buildingTrack'),fill=this.querySelector('.buildingFill')
   const update=()=>{
    const elapsed=Date.now()-start
    const {message,percent}=progress(elapsed,edit)
    if(message!==stage.textContent)stage.innerHTML='<span>'+message+'</span>'
    fill.style.width=percent+'%'
    track.setAttribute('aria-valuenow',Math.floor(percent))
    if(elapsed<writingMs)this.timer=setTimeout(update,Math.min(3000,writingMs-elapsed))
   }
   update()
  }
  disconnectedCallback(){clearTimeout(this.timer)}
 })
}

function estimate(elapsed,edit){
 if(elapsed>=writingMs)return de?'Es dauert länger als erwartet.':'This is taking longer than expected.'
 if(elapsed>=estimateMs(edit))return de?'Wir sind noch dabei. Es kann insgesamt bis zu 8 Minuten dauern.':
  'We’re still working. This can take up to 8 minutes in total.'
 if(edit)return de?'Kleine Änderungen können in Sekunden fertig sein. Plane für ein neues Design etwa 5 Minuten ein.':
  'Small edits can take seconds. Allow about 5 minutes for a redesign.'
 return de?'Plane insgesamt etwa 6 Minuten ein.':'Allow about 6 minutes in total.'
}

// Only change the live region at the two milestones. Leaving the studio or
// replacing the loading screen automatically cancels the outstanding timer.
if(globalThis.customElements&&!customElements.get('dm-build-estimate')){
 customElements.define('dm-build-estimate',class extends HTMLElement{
  connectedCallback(){
   const start=Number(this.dataset.start),edit=this.dataset.edit!==undefined
   if(!start)return
   const update=()=>{
    const elapsed=Date.now()-start
    const message=estimate(elapsed,edit)
    if(message!==this.textContent)this.textContent=message
    const target=estimateMs(edit)
    if(elapsed<writingMs)this.timer=setTimeout(update,(elapsed<target?target:writingMs)-elapsed)
   }
   update()
  }
  disconnectedCallback(){clearTimeout(this.timer)}
 })
}

export function waitEstimate(edit,startedAt){
 const now=Date.now()
 // Older saved jobs have no timestamp. Show the total estimate without
 // pretending their wait started when the tab reopened.
 const start=safeStart(startedAt,now)
 return '<dm-build-estimate data-start="'+(start??'')+'"'+(edit?' data-edit':'')+'>'+estimate(now-(start??now),edit)+'</dm-build-estimate>'
}

export function building(resuming=false,edit=false,startedAt,accepted=false){
 const title=edit?(de?'Wir ändern <em>deine Karte.</em>':'Updating <em>your card.</em>'):
  de?'Deine Karte <em>entsteht.</em>':'Making <em>your card.</em>'
 let note=de?'Lass diesen Tab bitte offen, bis die Vorschau erscheint.':'Please keep this tab open until your preview appears.'
 if(resuming)note=edit?
  (de?'Dein Entwurf ist gespeichert. Du musst deine Änderung nicht erneut senden.':'Your draft is saved. No need to submit your change again.'):
  (de?'Dein Entwurf ist gespeichert. Wir schauen nach, ob deine Vorschau fertig ist.':'Your draft is saved. We’re checking for your preview.')
 if(accepted)note=de?'Du kannst diesen Tab schließen. Sobald die Vorschau fertig ist, findest du sie unter „Meine Karten“.':'You can close this tab. Your preview will appear in My cards when it’s ready.'
 const start=resuming?startedAt:Date.now()
 // Keep the changing meter outside the live region so a screen reader only
 // announces meaningful timing changes, not a stream of estimated values.
 return '<section class="cardBuilding">'+courier+
  '<div class="buildingCopy"><h1>'+title+'</h1>'+progressBar(edit,start)+
  '<p role="status" aria-atomic="true">'+waitEstimate(edit,start)+' '+note+'</p>'+
  (accepted?'<a class="link" href="#account">'+(de?'Meine Karten öffnen':'Open My cards')+' →</a>':'')+'</div></section>'
}
