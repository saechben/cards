// Sensitive headers and form bodies must never follow provider redirects.
// The deployed compatibility date supports "manual". Each caller checks .ok.
export function providerFetch(url,options){
 return fetch(url,{...options,redirect:'manual'})
}
