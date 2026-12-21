// Offline provider contract tests. No user key or live provider needed.
const assert=require('node:assert/strict')
const {defaults}=require('./engine')
const {request}=require('./deepseek')
const secret='test-only-'+Date.now()
process.env.DEEPSEEK_API_KEY=secret
assert(!require('./runtime').environment({lmp:'lmp.exe'}).DEEPSEEK_API_KEY)
const signal=new AbortController().signal
const run=(payload,backend)=>request({model:'deepseek-flash',question:'更改预弛豫',current:{...defaults,extra:'SECRET_PATH'},result:{selected:11,atoms:['PRIVATE_TRAJECTORY']},...payload},{ready:true,cores:2},{state:'idle',cwd:'PRIVATE_FOLDER',log:'RAW_LOG'},signal,backend)
const fake=command=>async(url,opts)=>{
 assert.equal(url,'https://api.deepseek.com/chat/completions')
 assert.equal(opts.headers.Authorization,'Bearer '+secret)
 assert.equal(opts.redirect,'error')
 assert(![secret,'SECRET_PATH','PRIVATE_TRAJECTORY','PRIVATE_FOLDER','RAW_LOG'].some(s=>opts.body.includes(s)))
 const j=JSON.parse(opts.body)
 assert.equal(j.tools[0].function.name,'studio')
 assert(j.messages[0].content.includes('materials')&&j.messages.at(-1).content.includes('selected'))
 return {ok:true,json:async()=>({choices:[{message:{tool_calls:[{function:{name:'studio',arguments:JSON.stringify(command)}}]}}]})}
}
;(async()=>{
 const {command:c}=await run({},fake({action:'edit',patch:{H:30,every:10000,relax:20000}}))
 assert.equal(c.patch.newton,23);assert.equal(c.patch.every,10000)
 const analysis=await run({},fake({action:'analyze',mode:'removal',filters:{low:2},frame:-1}))
 assert(analysis.command.filters.heightOn)
 for(const cmd of [{action:'clear'},{action:'edit',patch:{solver:'fake'}},{action:'edit',patch:{H:-5}},{action:'run',patch:{cpu:3}},{action:'run',patch:{potential:'../leak'}},{action:'style',style:{hit:'<img>'}},{action:'analyze',mode:'stress',field:'cn'},JSON.parse('{"action":"run","patch":{"__proto__":{}}}')])await assert.rejects(run({},fake(cmd)))
 for(const status of [401,402,429,500])await assert.rejects(run({},async()=>({status,ok:false})),e=>!e.message.includes(secret))
 await assert.rejects(run({model:'other'},fake({action:'save'})),/DeepSeek only/)
 await assert.rejects(run({question:secret},fake({action:'save'})),/credentials/)
 const t=await run({test:true},async(url,o)=>{assert(!o.body.includes('selected'));return {ok:true,json:async()=>({choices:[{message:{content:'OK'}}]})}})
 assert(t.ok)
 console.log('PASS DeepSeek contract, unit-preserving patch, redaction, validation and error handling')
})().catch(e=>{console.error(e);process.exitCode=1})
