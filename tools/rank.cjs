// node tools/rank.cjs RUN
const fs=require('node:fs'), path=require('node:path')
function rank(posts, kernels={}){
  const boards={综合:[],专项:[],趋势:[]}, seen=new Set()
  let pending=0, skipped=0
  const ok=x=>typeof x==='string' && x.trim().length>0
  const point=x=>Number.isInteger(x)&&x>=0&&x<=5
  const key=x=>{
    try {const u=new URL(x);return u.origin+u.pathname.replace(/\/+$/,'')}catch{return x}
  }
  for(const p of posts){
    const r=p.review
    if(!r){pending++;continue}
    if(r.grade==='D'){skipped++;continue}
    const {grade,marks=[],reason,gap,baseline,structure,gain,frame,work}=r
    const id=work||p.url
    if(![p.url,id,reason,gap,baseline,structure,gain,frame].every(ok)||!/^https:\/\//.test(p.url)){pending++;continue}
    let board,score
    if(!Array.isArray(marks)){pending++;continue}
    if(grade==='S'||grade==='A'){
      if(marks.length!==5||!marks.every(point)||marks[1]<3||
        r.femaleOriginal!==true||!Number.isInteger(r.verifiedLikes)||r.verifiedLikes<=1000||
        !ok(r.marketEvidence)||!ok(r.feedback)||
        (grade==='S'&&(!ok(r.remake)||!/^https:\/\//.test(r.remake)||[key(id),key(p.url)].includes(key(r.remake))||Math.min(...marks)<3))){pending++;continue}
      board='综合'
      score=marks.reduce((n,v,i)=>n+v*[5,5,4,4,2][i],0)
    }else if(grade==='B'&&ok(r.specialty)&&point(r.strength)&&r.strength>=3){
      board='专项';score=r.strength
    }else if(grade==='C'&&ok(r.signal)&&Number.isSafeInteger(r.independent)&&r.independent>=0){
      board='趋势';score=r.independent
    }else{pending++;continue}
    boards[board].push({...r,url:p.url,id,score})
  }
  for(const k of Object.keys(boards)){
    const top=[]
    // Give verified S entries precedence before limiting the combined board to five.
    for(const x of boards[k].sort((a,b)=>Number(b.grade==='S')-Number(a.grade==='S')||b.score-a.score)){
      if(seen.has(key(x.id))||seen.has(key(x.url)))continue
      seen.add(key(x.id));seen.add(key(x.url));top.push(x)
      if(top.length===(k==='趋势'?3:5))break
    }
    boards[k]=top
  }
  const pendingKernels=[], selected=[], priorities=new Set()
  for(const {url,grade} of boards.综合){
    const {line,checks,reason,priority}=kernels?.[url]??{}
    if(!ok(line)||!ok(reason)||!Array.isArray(checks)||checks.length!==4||
       !checks.every(v=>v===null||typeof v==='boolean')||
       !Number.isSafeInteger(priority)||priority<0||
       (priority>0&&(grade!=='S'||!checks.every(v=>v===true)||priorities.has(priority)))){
      pendingKernels.push(url)
    }else if(priority>0){
      priorities.add(priority)
      selected.push({url,line,reason,priority})
    }
  }
  const design=pendingKernels.length?[]:selected.sort((a,b)=>a.priority-b.priority)
  return {...boards,待核:pending,略过:skipped,内核待评:pendingKernels,表现候选:design,
    优先设计:design[0]?.url??null,建议测试:null}
}
module.exports=rank
if(require.main===module){
  const dir=process.argv[2]
  const files=fs.readdirSync(dir).filter(f=>/^w\d+\.json$/.test(f))
  if(!files.length)throw Error('没有分组回报')
  const file=path.join(dir,"kernels.json")
  const kernels=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,"utf8")):{}
  console.log(JSON.stringify(rank(files.flatMap(f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')).flatMap(a=>a.posts||[])),kernels),null,2))
}
