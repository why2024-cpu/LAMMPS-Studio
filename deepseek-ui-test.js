// Real localhost server, real bundled LAMMPS, deterministic provider replies.
const {chromium}=require('playwright')
const fs=require('fs'),path=require('path'),assert=require('assert/strict')
const home=process.env.STUDIO_TEST_RUNS=fs.mkdtempSync(path.join(require('os').tmpdir(),'studio-deepseek-'))
process.env.STUDIO_PORT='19743'
delete process.env.DEEPSEEK_API_KEY
const server=require('./server')
const url='http://127.0.0.1:'+require('./runtime').port
let cmd,requests=0
global.fetch=async(endpoint,opts)=>{
 assert.equal(endpoint,'https://api.deepseek.com/chat/completions')
 assert.equal(opts.headers.Authorization,'Bearer test-only-secret')
 requests++
 const message=cmd?{tool_calls:[{function:{name:'studio',arguments:JSON.stringify(cmd)}}]}:{content:'OK <b>text</b>'}
 return {ok:true,json:async()=>({choices:[{message}]})}
}
;(async()=>{
 await new Promise(resolve=>server.listen(19743,'127.0.0.1',resolve))
 const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu','--disable-background-networking','--no-first-run']})
 try{
  const tab=await browser.newPage({viewport:{width:1360,height:880}})
  tab.on('pageerror',e=>{console.error(e);process.exitCode=1})
  tab.setDefaultTimeout(12000)
  const click=id=>tab.click('#'+id),wait=fn=>tab.waitForFunction(fn)
  const ask=async(c,text='调整参数')=>{
   cmd=c;await tab.fill('#dsPrompt',text);await click('dsSend')
   await wait(()=>!$('dsPlan').hidden||!$('dsSend').disabled)
   if(c&&await tab.isHidden('#dsPlan'))throw Error(await tab.innerText('#dsNotice'))
  }
  const apply=async()=>{await click('dsConfirm');await wait(()=>!$('dsSend').disabled);assert.equal(await tab.innerText('#dsNotice'),'')}
  await tab.goto(url);await tab.waitForSelector('#startNew:enabled')
  await click('startSettings');await click('deepseekTab')
  await tab.fill('#dsSecret','test-only-secret');await click('dsTest')
  await wait(()=>$('dsTestState').textContent.includes('已连接'))
  await click('dsApply');await click('startNew');await click('createProject');await click('openAssistant')
  await ask(null,'如何设置？')
  assert.equal(await tab.locator('#dsLog b').count(),0)
  await ask({action:'edit',page:'solver',patch:{every:10000,relax:20000}})
  assert.equal(await tab.evaluate(()=>p.every),200)
  if(process.env.STUDIO_CAPTURE_DIR)await tab.screenshot({path:path.join(process.env.STUDIO_CAPTURE_DIR,'assistant.png')})
  await apply();assert.equal(await tab.inputValue('#every'),'10000')
  await ask({action:'run'});await click('dsReject')
  assert.equal(await tab.evaluate(()=>job.state),'idle')
  await ask({action:'run',patch:{L:28,W:20,H:14,R:5,x:9,y:10,distance:1,gap:3,depth:.5,relax:2,down:100000,speed:10000,every:2}})
  await apply();await wait(()=>job.state==='done')
  await ask({action:'analyze',mode:'removal',filters:{low:2},frame:-1,style:{size:.8,hit:'#ff0000',baseAlpha:40}})
  await apply()
  assert(await tab.evaluate(()=>resultFrame.index===resultFrame.frames-1&&currentOptions().min===2&&display.size===.8&&display.highlight==='#ff0000'))
  await ask({action:'analyze',mode:'stress',field:'mises',filters:{from:0},style:{units:'nano'}})
  await apply()
  assert(await tab.evaluate(()=>resultFrame.analysisField==='mises'&&units.preset==='nano'))
  await ask({action:'atomCSV'});await apply();assert((await tab.innerText('#csvNote')).includes('.csv'))
  await ask({action:'edit',patch:{every:30}});await tab.evaluate(()=>render(0));await click('dsConfirm')
  assert.equal(await tab.evaluate(()=>p.every),2)
  assert(!JSON.stringify(await tab.context().storageState()).includes('test-only-secret'))
  assert(!fs.existsSync(path.join(home,'.studio/settings.json'))||!fs.readFileSync(path.join(home,'.studio/settings.json'),'utf8').includes('test-only-secret'))
  console.log('PASS UI assistant, approval, real trajectory, stats, color, units, CSV, stale proposals',requests)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
