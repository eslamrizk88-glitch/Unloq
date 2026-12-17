import {check,Fault} from './rules.js'
// Local opt-in integration. Only aggregate counters cross this boundary.
export function metrics(view){
  return {
    pendingDispatch:view.orders.filter(x=>x.state==='paid').length,
    unmatched:view.orders.filter(x=>!x.matched).length,
    refundedOrders:view.orders.filter(x=>x.refunded>0).length,
    paused:view.deals.filter(x=>x.paused).length,
    belowMinimum:view.deals.filter(x=>!x.lock&&!x.quote.hit).length,
    unfilledRequests:view.requests.filter(x=>!x.campaign).length
  }
}
export async function summarize(view,lang,transport=fetch){
  const model=process.env.UNLOQ_LOCAL_MODEL
  check(model&&/^[a-zA-Z0-9._:/-]{1,100}$/.test(model),'MODEL_OFF')
  try{
    const input='You are a read-only operations analyst for a simulated marketplace. Write in '+(lang==='ar'?'Arabic':'English')+'. Give three short next checks based only on these counts. Avoid names, financial or legal conclusions and invented context. '+JSON.stringify(metrics(view))
    const response=await transport('http://127.0.0.1:11434/api/generate',{
      method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({model,prompt:input,stream:false,options:{temperature:0.2,num_predict:300}}),
      signal:AbortSignal.timeout(30000)
    })
    if(!response.ok)throw Error()
    const output=await response.json()
    if(typeof output.response!=='string'||!output.response.trim())throw Error()
    return output.response.slice(0,2000)
  }catch{throw new Fault('MODEL_UNAVAILABLE',503)}
}
