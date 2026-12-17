export const join=(...a)=>a.join('/').replace(/\/+/g,'/')
export const extname=f=>(/\.[^./]*$/.exec(f)||[''])[0]
