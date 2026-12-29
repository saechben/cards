// Sensitive headers and form bodies must never follow provider redirects.
// The deployed compatibility date supports "manual". Each caller checks .ok.
export function providerFetch(url,options){
 return fetch(url,{...options,redirect:'manual'})
}

const failures={
 provider_quota:[503,'The studio has reached its AI usage limit. Please check back later.'],
 provider_rate_limit:[429,'The studio is busy. Please wait a moment before trying again.','Voice is busy. You can type instead or try again later.'],
 provider_timeout:[504,'The studio took too long to respond. Please try again.','Voice took too long to respond. You can type instead.'],
 provider_unavailable:[502,'The studio couldn’t finish that request. Please try again later.','Voice is temporarily unavailable. You can type instead.']
}
export class ProviderError extends Error{
 constructor(code='provider_unavailable',voice=false,timeoutSource){
  const [status,message,voiceMessage]=failures[code]
  super(voice&&voiceMessage||message)
  this.status=status
  this.code=code
  if(code==='provider_timeout'&&timeoutSource)this.timeoutSource=timeoutSource
 }
}

// Never relay provider messages, account identifiers or request details.
// A spending cap and depleted credits can look identical. Neither has a
// reliable reset time. Only an ordinary throttle gets a Retry-After value.
function classify(response,error,voice){
 const has=code=>error?.code===code||error?.type===code
 if(response.status===402||['insufficient_quota','billing_hard_limit_reached','usage_limit_reached',
  'api_key_spend_limit_exceeded','organization_usage_limit_exceeded','organization_spend_limit_exceeded',
  'project_spend_limit_exceeded','credit_balance_exhausted'].some(has)){
  return new ProviderError('provider_quota')
 }
 if(response.status===429||has('rate_limit_exceeded')||has('rate_limit_error')){
  const failure=new ProviderError('provider_rate_limit',voice)
  const seconds=response.headers.get('Retry-After')
  failure.retryAfter=/^[1-9]\d{0,4}$/.test(seconds)&&Number(seconds)<=86400?Number(seconds):60
  return failure
 }
 if([408,504].includes(response.status))return new ProviderError('provider_timeout',voice,'upstream')
 return new ProviderError('provider_unavailable',voice)
}

// Make a single attempt. A timed-out request may still incur a charge.
export async function aiRequest(url,options,kind='writing'){
 const voice=kind!=='writing'
 try{
  const response=await providerFetch(url,options)
  if(!response.ok){
   const data=await response.json().catch(()=>null)
   throw classify(response,data?.error,voice)
  }
  if(kind==='realtime')return response
  const data=await response.json()
  if(data?.error||data?.status==='failed')throw classify(response,data?.error,voice)
  if(!data||typeof data!=='object'||Array.isArray(data))throw new ProviderError('provider_unavailable',voice)
  return data
 }catch(error){
  if(error instanceof ProviderError)throw error
  // Only an expired request signal proves the local deadline fired.
  if(options.signal?.aborted)throw new ProviderError('provider_timeout',voice,'deadline')
  const timeout=['TimeoutError','AbortError'].includes(error?.name)
  throw new ProviderError(timeout?'provider_timeout':'provider_unavailable',voice)
 }
}
