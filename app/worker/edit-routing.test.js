import test from 'node:test'
import assert from 'node:assert/strict'
import {revisionScope} from './revision.js'

const requests=[
 ['low',false,[
  'Change just the cover title to Aboard.',
  'Fix the spelling mistake in her name.',
  'Change the title to “Start over”.',
  'Replace “Marie” with “Maria”.',
  'Change the background to #cb7344. Keep all other text, artwork, styling and interactions exactly as they are.',
  'Ändere den Titel in „Montag“.',
  'Nur die Überschrift auf „Ferien“ ändern.',
  'Bitte den Namen Bea durch Ina ersetzen.',
  'Bitte korrigiere den Tippfehler im letzten Satz.',
  'Change the year to 2027, do not redesign the card.'
 ]],
 ['medium',false,[
  'Make the ending funnier.',
  'Set the title to something more heartfelt.',
  'Make it warmer.',
  'Change the title to Welcome and soften the text.',
  'Crop the first picture more tightly.',
  'Formuliere die erste Seite etwas persönlicher.',
  'Ändere den Titel in etwas Fröhlicheres.',
  'Change the date to 2 May. Add a cherry.',
  'Hazlo más personal.',
  'Use high reasoning effort.'
 ]],
 ['high',false,[
  'Animate the boat so it carries the last photo away.',
  'Change the title to Rain and add a transition into the letter.',
  'Make the whole card feel like a field notebook.',
  'Ändere die Farbe zu blau und ergänze einen Übergang.',
  'Ein schönerer Übergang zwischen den Seiten.',
  'Bitte ein anderes Aufklappen mit einer Falte in der Mitte.',
  'Translate all the pages and draw a small lantern.'
 ]],
 ['high',true,[
  'Redesign the card as a concert programme.',
  'Make it a pop-up book from scratch.',
  'Bitte die Karte komplett neu gestalten.',
  'Ich möchte ein neues Design mit Sternen.'
 ]]
]
for(const [effort,rebuild,examples] of requests){
 test('English and German revision scope selects '+effort+(rebuild?' full rebuild':' targeted edits'),()=>{
  for(const request of examples)assert.deepEqual(revisionScope(request),{effort,rebuild},request)
 })
}
