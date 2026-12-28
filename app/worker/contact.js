// The support inbox is public by design. Seller details are separate.
export function supportEmail(env){
 const value=typeof env.SUPPORT_EMAIL==='string'?env.SUPPORT_EMAIL.trim():''
 return /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(value)?value:undefined
}
