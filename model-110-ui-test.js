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

 await click('startNew');await click('createProject');await page.waitForSelector('#shape')
 await page.selectOption('#shape','frustum')
 await page.fill('#topRadius','7');await page.fill('#bottomRadius','4');await page.fill('#h','11')
 await page.waitForFunction(()=>plan?.script.includes('region cutter cone z 17 18 4 7 26 37'))
 await page.fill('#L','500');await page.fill('#W','300');await page.fill('#H','200')
 await page.waitForFunction(()=>plan?.script.includes('region sample block 0 500 0 300 0 200'))
 await page.fill('#L','60');await page.fill('#W','36');await page.fill('#H','22')
 await page.locator('nav button').nth(1).click()
 await click('materialFinder summary')
 await page.fill('#findMat','Ar⁺');await page.selectOption('#chooseMat','argon');await page.fill('#molN','3');await click('useMat')
 await page.waitForFunction(()=>p.argon===3&&plan?.script.includes('set group ions charge 1.0'))
 await click('fill');await page.waitForFunction(()=>cloud?.stats?.counts[0]===3)
 assert.equal(await page.evaluate(()=>cloud.stats.grain),0)
 await page.locator('nav button').nth(2).click()
 await page.waitForSelector('#beamRadius')
 await page.locator('nav button').nth(3).click()
 if(await page.evaluate(()=>info.cores>=2)){await page.fill('#cpu','2');await page.waitForFunction(()=>p.cpu===2&&plan?.available)}
 await page.locator('nav button').nth(1).click()
 await page.fill('#argon','0');await page.waitForSelector('#tip')
 await page.waitForFunction(()=>plan?.script.includes('region cutter cone z 17 18 4 7 26 37'))
 console.log('PASS large model, frustum, Ar finder, real fill, MPI selection, restore')
}catch(e){await snap('failed');console.error(await page.locator('#feedback').allTextContents());throw e}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
