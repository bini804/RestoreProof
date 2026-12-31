'use strict';
const $=id=>document.getElementById(id);
let base=null, report=null, token=0, previous=null, drill=false;
function element(tag,text,cls=''){
  const n=document.createElement(tag);
  n.textContent=text;n.className=cls;
  return n;
}
function render(note){
  $('notice').textContent=note;
  $('manifest').disabled=!base;
  $('report').disabled=!report;
  $('baseline').textContent=base?base.length+' baseline files':'Select originals';
  $('target').textContent=report?report.rows.filter(r=>r.actual).length+' recovered files':'Choose a restore';
  $('summary').textContent='';
  $('rows').textContent='';
  $('retry').hidden=!drill||!report;
  $('delta').textContent='';
  if(!report)return;
  if(report.changes){
    const d=report.changes;
    $('delta').textContent='Since last scan  /  '+d.cleared.length+' cleared  ·  '+
      d.introduced.length+' new  ·  '+d.remaining.length+' still open';
  }
  const r=report,percent=Math.round(100*r.verified/r.files);
  $('summary').innerHTML=`<svg viewBox="0 0 100 100" aria-label="Verified percentage">
    <circle cx="50" cy="50" r="41" fill="none" stroke="#38665a" stroke-width="9"/>
    <circle cx="50" cy="50" r="41" fill="none" stroke="#a6e7b1" stroke-width="9" stroke-linecap="round"
    transform="rotate(-90 50 50)" stroke-dasharray="${percent*2.5761} 258"/>
    <text x="50" y="57" text-anchor="middle" fill="white" font-size="21">${percent}%</text></svg>
    <div><b>${r.verified} / ${r.files}</b>Exact matches</div>
    <div><b>${r.bytes.toLocaleString()} B</b>Verified bytes</div>
    <div><b>${r.attention}</b>Need attention</div>`;
  const filtered=r.rows.filter(row=>[true,row.status!=='Verified',row.status==='Verified'][$('filter').selectedIndex]);
  if(!filtered.length)$('rows').textContent='No results for this filter.';
  for(const row of filtered){
    const d=element('details',''), s=element('summary','','file');
    s.append(element('span',row.status,row.status),element('b',row.path),
      element('i',(row.actual||row.expected).size+' B'),element('strong','+'));
    const lines=[['Expected',row.expected],['Restored',row.actual]].map(([title,entry])=>
      title+'   '+(entry?entry.path+'  ·  '+entry.size+' B\n'+entry.sha256:'absent'));
    d.append(s,element('p',row.action),element('pre',lines.join('\n')));
    $('rows').append(d);
  }
}
async function process(kind,files){
  const id=++token;
  report=null;
  $('filter').selectedIndex=0;
  if(['original','import','sample','reset'].includes(kind)){
    base=null;previous=null;drill=false;
  }
  if(kind==='restore'||kind==='flat')drill=false;
  render('Checking files locally…');
  const progress=(i,n)=>{if(token===id)$('notice').textContent='Reading '+i+' / '+n;};
  try {
    if(kind==='reset')return render('Cleared. Choose originals or load the synthetic drill.');
    if(kind==='retry'&&!drill)throw Error('Load the example first.');
    if(!window.crypto?.subtle)throw Error('Use the local 127.0.0.1 address in the README.');
    let next=base, restored=null;
    if(kind==='sample'||kind==='retry'){
      const f=(name,s)=>new File([s],name);
      next=await Recovery.snapshot([f('ledger.csv','batch,qty\nA,20'),f('catalog.txt','Maple'),f('stock.csv','lot,unit\n1,4'),
        f('notes.md','shift 1'),f('labels.txt','blue'),f('route.json','[]'),f('terms.txt','v1')]);
      restored=await Recovery.snapshot([f('ledger.csv','batch,qty\nA,21'),f('catalog.txt','Maple'),f('stock.csv','lot,unit\n1,4'),
        f('labels.txt','blue'),f('route.json','[]'),f('old-terms.txt','v1'),f('draft.txt','extra')]);
      if(kind==='retry'){
        restored=await Recovery.snapshot([f('ledger.csv','batch,qty\nA,20'),f('catalog.txt','Maple'),
          f('stock.csv','lot,unit\n1,4'),f('notes.md','shift 1'),f('labels.txt','blue'),
          f('route.json','[]'),f('terms.txt','v1')]);
      }
    }else if(kind==='import'){
      if(files[0].size>2000000)throw Error('Manifest exceeds 2 MB.');
      const doc=JSON.parse(await files[0].text());
      if(doc.format!=='restoreproof-1')throw Error('Choose a RestoreProof manifest.');
      next=Recovery.validate(doc.files);
    }else if(kind==='original')next=await Recovery.snapshot(files,progress);
    else {
      if(!base)throw Error('Choose trusted originals or open a manifest first.');
      restored=kind==='empty'?[]:await Recovery.snapshot(files,progress);
    }
    if(id!==token)return;
    base=next;
    if(restored){
      report=Recovery.compare(base,restored);
      if(previous)report.changes=Recovery.changes(previous,report);
      previous=report;
      if(kind==='sample'||kind==='retry')drill=true;
    }
    render(kind==='retry'?'Synthetic recheck complete. No files were modified.':kind==='sample'?'Synthetic drill · Expand a file for evidence and recovery steps.':
      report?'Inspection complete. Expand any file for details.':'Baseline ready. Save the manifest separately and select the recovered copy.');
  }catch(e){if(id===token)render(e instanceof SyntaxError?'Invalid JSON. Select a saved manifest.':e.message);}
}
for(const name of ['original','import','restore','flat']){
  $(name).onchange=()=>{
    const files=Array.from($(name).files);
    $(name).value='';
    if(files.length)process(name,files);
  };
}
for(const name of ['sample','reset','empty','retry'])$(name).onclick=()=>process(name);
$('filter').onchange=()=>render($('notice').textContent);
function download(name,data){
  const a=element('a','');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
$('manifest').onclick=()=>download('manifest',{format:'restoreproof-1',files:base});
$('report').onclick=()=>download('recovery-checklist',report);
process('sample');
