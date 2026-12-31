const test=require('node:test');
const assert=require('node:assert/strict');
const {snapshot,compare,validate}=require('./audit.js');
const file=(path,data)=>new File([data],path);
test('classify all outcomes including same-size change',async()=>{
  const base=await snapshot([file('a','A'),file('b','B'),file('c','C'),file('d','D')]);
  const items=await snapshot([file('a','A'),file('b','E'),file('x','C'),file('z','Z')]);
  const result=compare(JSON.parse(JSON.stringify(base)),items);
  assert.deepEqual(result.rows.map(r=>r.status),['Missing','Changed','Moved','Extra','Verified']);
  assert.equal(result.bytes,1);
  assert.equal(result.rows[2].actual.path,'x');
});
test('ambiguous copies stay unresolved',async()=>{
  const a=await snapshot([file('a','x'),file('b','x')]);
  const b=await snapshot([file('d','x')]);
  assert.deepEqual(compare(a,b).rows.map(r=>r.status),['Missing','Missing','Extra']);
  assert.equal(compare(a,[]).attention,2);
});
test('reject malformed manifests',async()=>{
  const [row]=await snapshot([file('a','')]);
  for(const rows of [[],[row,row],[{...row,size:-1}],[{...row,path:'../x'}],[{...row,sha256:'bad'}]])
    assert.throws(()=>validate(rows));
});
test('reject excessive input before reading',async()=>{
  await assert.rejects(snapshot([{size:17*1024*1024}]));
  await assert.rejects(snapshot([]));
});
test('relative paths and report round trip without content',async()=>{
  const f=file('a','synthetic payload');
  Object.defineProperty(f,'webkitRelativePath',{value:'one/sub/a'});
  const manifest=await snapshot([f]);
  assert.equal(manifest[0].path,'sub/a');
  const report=JSON.stringify(compare(manifest,manifest));
  assert.equal(JSON.parse(report).verified,1);
  assert.doesNotMatch(report,/synthetic payload/);
});
test('rescan separates cleared issues, persistent mismatches and regressions',async()=>{
  const {changes}=require('./audit.js');
  const original=await snapshot([file('a','A'),file('b','B'),file('c','C')]);
  const first=compare(original,await snapshot([file('a','A'),file('c','x'),file('d','D')]));
  const second=compare(original,await snapshot([file('b','B'),file('c','X')]));
  const diff=changes(first,second);
  assert.deepEqual(diff.cleared.map(x=>x.path),['b','d']);
  assert.equal(diff.remaining[0].path,'c');
  assert.equal(diff.introduced[0].path,'a');
  assert.equal(second.verified,1);
});
