const {chromium}=require('playwright')
;(async()=>{
let browser=await chromium.launch({channel:'chrome',args:['--disable-gpu','--disable-background-networking','--disable-component-update','--no-first-run']})
try{
let page=await browser.newPage({viewport:{width:1360,height:930}})
page.setDefaultTimeout(12000);page.on('pageerror',e=>{console.error(e);process.exitCode=1})
process.env.STUDIO_TEST_RUNS=require('fs').mkdtempSync(require('path').join(require('os').tmpdir(),'studio-ui-'))
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),home=process.env.STUDIO_TEST_RUNS

const server=require('./server')
const base='http://127.0.0.1:'+require('./runtime').port
await page.route('**/*',route=>route.abort())
await page.route(base+'/**',async route=>{
 const req=route.request(),incoming=require('stream').Readable.from([req.postDataBuffer()||''])
 Object.assign(incoming,{url:new URL(req.url()).pathname,headers:{...req.headers(),host:new URL(base).host},method:req.method()})
 let status,headers
 server.emit('request',incoming,{writeHead(s,h){status=s;headers=h},end(body){route.fulfill({status,headers,body})}})
})
const snap=async tag=>{if(process.env.STUDIO_CAPTURE_DIR)await page.screenshot({path:path.join(process.env.STUDIO_CAPTURE_DIR,tag+'.png')})}
const click=s=>page.click('#'+s)
const check=async tag=>{
 const report=await page.evaluate(()=>{
  const left=[]
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  while(walk.nextNode()){
   const n=walk.currentNode
   if(!n.parentElement.closest('[hidden],script,style,dialog:not([open]),[translate=no],#log,#recent,#projectCaption')&&/[\u3400-\u9fff]/.test(n.data)&&n.parentElement.getClientRects().length)left.push(n.data)
  }
  return {left,overflow:document.documentElement.scrollWidth-innerWidth}
 })
 assert.deepEqual(report.left,[],tag+' '+JSON.stringify(report.left))
 assert.equal(report.overflow,0)
}
try{
 await page.goto(base);await page.waitForSelector('#startNew:enabled')
 await snap('welcome')
 await click('startAbout');await page.waitForSelector('#credits')
 assert.equal(await page.innerText('#credits'),'xjtuwhy & GPT6.3')
 await click('dismiss');await click('localChoice')
 await page.waitForSelector('#installed')
 if(process.env.STUDIO_LMP){
  await page.fill('#solverPath',process.env.STUDIO_LMP)
  await click('addPath')
  await page.waitForSelector('.solverRow input:checked')
  await click('probeSolver')
  await page.waitForFunction(()=>info.mode==='local'&&info.ready)
  await snap('solver')
 }
 await click('dismiss')
 if(await page.evaluate(()=>info.bundled)){
  await click('bundledChoice');await page.waitForFunction(()=>info.mode==='bundled'&&info.ready)
 }else{
  assert(await page.isDisabled('#bundledChoice'))
  if(process.env.STUDIO_LMP)assert.equal(await page.evaluate(()=>info.mode),'local')
 }
 await click('startSettings');await page.selectOption('#langPref','en')
 await page.selectOption('#stylePref','dark');await page.selectOption('#bgPref','custom')
 await page.fill('#bgColor','#13283e');await page.uncheck('#gridPref');await page.fill('#portPref','18880')
 await click('applyPref')
 await page.waitForSelector('html[lang=en]');await page.reload();await page.waitForSelector('#startNew:enabled')
 assert.equal(await page.evaluate(()=>info.preferences.port),18880)
 assert.equal(await page.evaluate(()=>document.body.dataset.grid),'off')
 assert.equal(await page.evaluate(()=>document.body.dataset.style),'dark')
 await check('home');await snap('english')
 await click('startNew');await click('createProject');await page.waitForSelector('#shape')
 assert.equal(await page.evaluate(()=>document.getElementById('stage').style.background),'rgb(19, 40, 62)')
 for(let i=0;i<6;i++){
  await page.locator('nav button').nth(i).click()
  await page.waitForTimeout(110)
  if(i===1){await click('materialFinder summary').catch(()=>{});await page.fill('#findMat','silicon');assert((await page.locator('#chooseMat option').count())>0)}
  await check('page '+i)
  if(i===0||i===3)await snap('stage'+i)
 }
 await click('settingsButton');await page.selectOption('#langPref','zh');await click('applyPref')
 await page.waitForSelector('html[lang="zh-CN"]')
 assert.equal(await page.textContent('#title'),'结果分析')
 console.log('PASS startup, solver options, settings, bilingual workflow and persistence')
}catch(e){await snap('failed');console.error(await page.locator('#feedback').allTextContents());throw e}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
