'use strict';
const Recovery=(()=>{
  const instructions={
    Missing:'Retrieve the original from another trusted copy.',
    Changed:'Quarantine the restored copy and compare with a trusted version.',
    Moved:'Verify the new path and restore the expected location.',
    Extra:'Check provenance before accepting this extra file.',
    Verified:'Byte count and SHA-256 match the baseline.'
  };
  function validate(list,empty=false){
    if(!Array.isArray(list)||list.length>500||(!empty&&!list.length))
      throw Error('Select a nonempty baseline of at most 500 files.');
    const seen=new Set();
    return list.map(({path,size,sha256})=>{
      if(typeof path!=='string'||path.length>240||/[\\\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(path)||
         path.split('/').some(x=>!x||x==='..'||x==='.')||seen.has(path))
        throw Error('Duplicate or invalid relative path.');
      seen.add(path);
      if(!Number.isSafeInteger(size)||size<0||size>16777216||typeof sha256!=='string'||!/^[a-f0-9]{64}$/.test(sha256))
        throw Error('Invalid byte count or SHA-256 digest.');
      return {path,size,sha256};
    });
  }

  async function snapshot(files,progress=()=>{}){
    const inputs=Array.from(files);
    if(!inputs.length||inputs.length>500||inputs.some(f=>f.size>16*1024*1024)||
       inputs.reduce((n,f)=>n+f.size,0)>128*1024*1024)
      throw Error('Choose 1–500 files up to 16 MiB each and 128 MiB total.');
    const records=[];
    for(const file of inputs){
      const path=file.webkitRelativePath?file.webkitRelativePath.split('/').slice(1).join('/'):file.name;
      const bytes=await file.arrayBuffer();
      if(bytes.byteLength!==file.size)throw Error('Read size changed. Select files again.');
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      const sha256=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
      records.push({path,size:file.size,sha256});
      progress(records.length,inputs.length);
    }
    return validate(records);
  }

  function compare(base,restored){
    const expected=validate(base), current=new Map(validate(restored,true).map(r=>[r.path,r]));
    const rows=[], absent=[],key=r=>r.size+'-'+r.sha256;
    function record(status,original,found){
      rows.push({status,path:(original||found).path,expected:original||null,actual:found||null,
        action:instructions[status]});
    }
    for(const entry of expected){
      const found=current.get(entry.path);
      if(found){
        record(key(entry)===key(found)?'Verified':'Changed',entry,found);
        current.delete(entry.path);
      }else absent.push(entry);
    }
    // Ambiguous duplicate content must not be assigned a guessed new path.
    const counts=new Map(),byDigest=new Map();
    for(const r of absent)counts.set(key(r),(counts.get(key(r))||0)+1);
    for(const r of current.values())byDigest.set(key(r),byDigest.has(key(r))?null:r);
    for(const r of absent){
      const candidate=byDigest.get(key(r));
      if(candidate&&counts.get(key(r))===1){
        record('Moved',r,candidate);
        current.delete(candidate.path);
      }else record('Missing',r);
    }
    for(const r of current.values())record('Extra',null,r);
    const rank=Object.keys(instructions);
    rows.sort((a,b)=>rank.indexOf(a.status)-rank.indexOf(b.status)||a.path.localeCompare(b.path));
    const verified=rows.filter(r=>r.status==='Verified');
    return {files:expected.length,verified:verified.length,bytes:verified.reduce((s,r)=>s+r.actual.size,0),
      total:expected.reduce((s,r)=>s+r.size,0),attention:rows.length-verified.length,rows};
  }
  // Compare findings by logical path. Removed extras count as cleared findings,
  // never as verified expected files.
  function changes(previous, current){
    const states=report=>new Map(report.rows.map(row=>[row.path,row.status]));
    const before=states(previous), after=states(current);
    const delta={cleared:[],introduced:[],remaining:[]};
    for(const path of new Set([...before.keys(),...after.keys()])){
      const from=before.get(path)||'Absent', to=after.get(path)||'Absent';
      const problem=s=>s!=='Verified'&&s!=='Absent';
      const change={path,from,to};
      if(problem(from)&&problem(to))delta.remaining.push(change);
      else if(problem(from))delta.cleared.push(change);
      else if(problem(to))delta.introduced.push(change);
    }
    return delta;
  }
  return {snapshot,compare,validate,changes};
})();
if(typeof module!=='undefined')module.exports=Recovery;
