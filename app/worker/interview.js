// The hosted interviewer can choose to finish on any turn. Match unambiguous
// stop commands here too so an explicit finish never depends on model output.
const stopPhrase=/(?:^|[.!?,…]\s*|\s+)(?:(?:i (?:don't|don’t|dont|do not) have (?:anything|any more|anything else)(?: to add)?|i have nothing (?:more |else )?to add|nothing (?:else|more)(?: to add)?|that(?:'|’)?s (?:it|all)(?: for now)?|i(?:'|’)?m (?:done|finished)|(?:please )?(?:end|finish|stop) (?:the )?interview|(?:please )?(?:make|create) (?:my|the) card(?: now)?|ich (?:habe?|hab) nichts mehr (?:zu sagen|hinzuzufügen|hinzuzufuegen)|das war(?:'|’)?s|das ist alles|ich bin fertig|interview beenden)(?:,? (?:thanks|thank you|please|danke))?)[.!?,…\s]*$/iu
export const done=text=>stopPhrase.test(text)
const content=text=>text.replace(stopPhrase,'').trim()

export function localInterview(input){
 const {messages,canAsk,photos}=input
 const answers=messages.filter((_,i)=>i%2===1)
 const first=content(answers[0]),all=answers.map(content).join(' ')
 const de=/\b(für|ist|meine[nr]?|zum|geburtstag|danke|ich|wir|und|hallo|bitte|liebe|blau|grün)\b/i.test(all)
 const ask=(en,german)=>({question:de?german:en})
 // Speech recognition sometimes substitutes another noun for "card".
 // In "the ... is for my mom", the recipient always follows "is for".
 const name=first.replace(/^(?:(?:it['’]s|this is|(?:the|this|my) .{1,32}? is|die karte ist) )?(?:(?:for|to|für|an) )?(?:my |meine[nr]? )?/i,'').split(/[,.:!?\n]|\s+(?:for|on|who|zum|zur|weil|and|und|turns|is|it['’]s)\s+|['’]s\b/i)[0].trim()
 const recipient=name.length&&name.length<=42&&name.split(/\s+/).length<=5?name[0].toUpperCase()+name.slice(1):de?'dich':'you'
 const styleAnswer=answers.find((_,i)=>i>0&&/should it look|simple design|style do you have|colour or style|visually|Wie soll|Welche Farbe/i.test(messages[i*2]))
 const style=content(styleAnswer||'')||all
 const theme=[['sea',/\b(blue|navy|sea|blau|meer|ocean)\b/i],['pine',/\b(green|pine|forest|grün|wald)\b/i],['sun',/\b(yellow|gold|sun|gelb|sonne|warm)\b/i],['rose',/\b(rose|pink|red|rosa|rot)\b/i]].find(([,re])=>re.test(style))?.[0]
 const lettering=/\b(modern|sans|minimal|clean|schlicht)\b/i.test(style)?'sans':/\b(serif|elegant|classic|klassisch)\b/i.test(style)?'serif':'hand'
 const motion=/no (?:motion|animation|transition)|keep it still|^still[.! ]*$|ohne (?:animation|bewegung)/i.test(style)?'still':/fade|soft transition|sanft/i.test(style)?'fade':'auto'
 const hasStyle=theme||lettering!=='hand'||motion!=='auto'||/handwrit|handschrift|vintage|playful|verspielt|surprise me|your choice|egal/i.test(all)
 const sentences=first.split(/(?<=[.!?])\s+/)
 const story=sentences.slice(1).filter(s=>!/^(?:please |bitte )?(?:make it|use |design|keep it|go with|mach |nimm |verwende )/i.test(s)).join(' ')
 if(canAsk&&answers.length===1&&first.length<105&&story.length<18){
  return ask('What would you love to say to '+recipient+'? A little moment you shared is a good place to start.','Was möchtest du '+recipient+' sagen? Vielleicht fällt dir ein gemeinsamer Moment ein.')
 }
 if(canAsk&&!hasStyle&&answers.length<3){
  return photos.length?ask('How should it look? You can name a colour, a mood or a photo for the cover.','Wie soll die Karte aussehen? Eine Farbe, eine Stimmung oder ein Foto für die Vorderseite reicht.'):
   ask('What colour or style would suit them?','Welche Farbe oder Schrift würde zu dieser Person passen?')
 }
 const note=content(answers.find((a,i)=>i>0&&/love to say|möchtest du/i.test(messages[i*2]))||'')||story||(!/^(?:for |to |für |an |.*? is for |it['’]s for |die karte ist für )/i.test(first)||first.length>55?first:'')
 const greeting=de?'Für ':'For '
 const photo=Number(/(?:photo|image|bild|foto)\s*(?:number |nr\.? )?(\d+)/i.exec(style)?.[1])
 const coverPhoto=/no (?:cover )?photo|text.only|ohne foto|nur text/i.test(all)?0:photo>0&&photo<=photos.length?photo:photos.length?1:0
 const occasion=/birthday|geburtstag/i.test(first)?(de?'Alles Gute zum Geburtstag!':'Happy birthday!'):greeting+recipient
 return {name:recipient,title:occasion,language:de?'de':'en',letter:note||occasion,theme:theme||'pine',lettering,motion,coverPhoto}
}
