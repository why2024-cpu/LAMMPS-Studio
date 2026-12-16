const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const home=process.env.STUDIO_TEST_RUNS=fs.mkdtempSync(path.join(os.tmpdir(),'studio-registry-'))
delete process.env.STUDIO_PORT
const r=require('./runtime')
assert.equal(r.port,18762)
assert.equal(r.parseHelp('Simulator - 1\nMPI STUBS\nzero tersoff').cores,1)
assert.equal(r.parseHelp('Simulator - 1\ntersoff/gpu').features.tersoff,false)
assert.throws(()=>r.parseHelp('unrelated'))
assert.throws(()=>r.discover('relative'))
assert.throws(()=>r.discover(process.execPath))
const settings=r.publicInfo().preferences
for(const port of [0,80,1000,65536,3.2])assert.throws(()=>r.configure({...settings,port}))
assert.throws(()=>r.configure({...settings,color:'bad'}))
r.configure({...settings,port:18832,language:'en',style:'dark'})
delete require.cache[require.resolve('./runtime')]
const fresh=require('./runtime')
assert.equal(fresh.port,18832);assert.equal(fresh.publicInfo().preferences.language,'en')
const server=require('./server')
server.on('listening',async()=>{
 try{
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/health')
  assert.equal((await res.json()).service,'LAMMPS Studio')
  const foreign=await fetch('http://127.0.0.1:'+fresh.port+'/preferences',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.org'},body:JSON.stringify(settings)})
  assert(!foreign.ok)
  console.log('PASS registry, serial, saved port and loopback service')
 }finally{server.close()}
})
server.listen(fresh.port,'127.0.0.1')
