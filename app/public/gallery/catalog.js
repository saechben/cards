const stories=[]
const sampleCatalog=Promise.all([
 import('./schema.js'),
 fetch('/gallery/stories.json',{signal:AbortSignal.timeout(6000)})
]).then(async ([{readStories},response])=>{
 if(!response.ok)throw Error('Missing gallery')
 stories.push(...readStories(await response.json()))
}).catch(()=>{
 document.body.classList.add('noSamples')
 document.querySelector('.shelf').textContent=document.documentElement.lang==='de'?
  'Die Beispiele sind gerade nicht verfügbar. Du kannst trotzdem deine eigene Karte gestalten.':
  'The sample collection is unavailable. You can still create your own card.'
})
