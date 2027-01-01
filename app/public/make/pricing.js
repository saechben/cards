// The public pages and the signed-in studio use the same price and offer copy.
export const amount=(config,compact=false)=>'CHF '+(config.price/100).toFixed(compact&&config.price%100===0?0:2)

export function firstCardOffer(de,price,signedIn=false,emailAuth=false){
 const first=signedIn?
  (de?'Deine erste Karte ist gratis.':'Your first card is free.'):
  emailAuth?(de?'Melde dich an und gestalte deine erste Karte gratis.':'Your first card is free when you sign up.'):
  (de?'Die erste Karte pro Google-Konto ist gratis.':'Your first card is free with a Google account.')
 const next=de?'Danach '+price+' pro Karte.':'Then '+price+' per card.'
 const headline='<strong>'+first+'</strong>'
 return {headline,text:first+' '+next,html:headline+' '+next}
}
