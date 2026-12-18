// node tools/sound-links.cjs RUN [--check FILE] "group key" ...
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const [dir,...args] = process.argv.slice(2)
const read = name => JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'))
const checking = args[0] === '--check'
const file = checking && args.splice(0,2)[1]
assert(args.length,'请指定要交付的曲目')
const groups = read('sounds.json').matches
const rows = fs.readdirSync(dir).filter(f=>/^w\d+\.json$/.test(f))
  .flatMap(f=>read(f)).flatMap(a=>a.posts.map(p=>({...p,account:a.id})))
const blocks = args.map(key=>{
  const found = groups.filter(g=>g.key===key)
  assert.equal(found.length,1,key)
  const {posts,accounts} = found[0]
  assert.deepEqual(new Set(posts.map(p=>p.account)),new Set(accounts))
  const sound = posts[0].sound
  assert(sound.toLowerCase().endsWith(' 的 '+key))
  const links = posts.map(p=>{
    const hits = rows.filter(r=>r.url===p.url)
    assert.equal(hits.length,1,p.url)
    const r=hits[0]
    assert.equal(r.account,p.account)
    assert.equal(r.sound,sound)
    assert.equal(p.sound,sound)
    assert.equal(r.date,p.date)
    assert.equal(new URL(r.url).pathname.split('/')[1],'@'+r.account)
    return '[@'+r.account+']('+r.url+')'
  })
  return '**'+sound+'**　'+links.join('、')
})
if(checking){
  const lines=fs.readFileSync(file,'utf8').split(/\r?\n/)
  for(const block of blocks) assert(lines.includes(block),'缺失或不匹配，请恢复原行 '+block)
  console.log('核对通过',blocks.length)
}else console.log(blocks.join('\n\n'))
