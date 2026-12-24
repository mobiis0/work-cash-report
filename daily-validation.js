// Daily ledger structure and reconciliation shared by rollover and report builder.
const compact=value=>String(value??'').replace(/\s/g,'');
const numeric=value=>typeof value==='number'&&Number.isFinite(value);
const equal=(a,b)=>Math.abs(a-b)<0.02;
const format=n=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2}).format(n);
export function resolveDailyBlock(sheet,{header,opening,closing,outgoing,columns,dateRow,limit}){
 const v=sheet.value,merged=new Set(sheet.mergedRanges||[]),outSubtotal=opening-2;
 const subtotalAt=r=>compact(v('C'+r))==='소계'||(!compact(v('C'+r))&&!compact(v('D'+r))&&merged.has('C'+r+':D'+r)&&columns.some(c=>numeric(v(c.col+r))));
 const candidates=[];
 for(let r=header+1;r<outSubtotal;r++)if(subtotalAt(r))candidates.push(r);
 const label=sheet.name+'!B'+dateRow;
 if(!(header<outSubtotal&&opening<closing&&closing<limit)||!subtotalAt(outSubtotal)||candidates.length!==1)
  return {errors:[label+': 입금·출금 소계 및 잔액 행을 유일하게 확인할 수 없습니다. 일일표 양식을 확인하세요.'],warnings:[]};
 const inSubtotal=candidates[0],expected=inSubtotal+1;
 const warnings=[];
 if(outgoing!==expected)warnings.push(label+': 출금 표시는 '+(outgoing?'B'+outgoing:'없음')+'이지만 입금 소계는 '+inSubtotal+'행이므로 실제 출금 구간은 '+expected+'~'+(outSubtotal-1)+'행입니다. 소계·잔액 대조 후 해당 구간을 출금으로 처리합니다.');
 return {header,inSubtotal,outgoing:expected,outSubtotal,net:opening-1,opening,closing,columns,warnings,errors:[]};
}
export function validateDailyBlock(sheet,b){
 const errors=[],warnings=[],v=sheet.value,where=sheet.name+'!';
 const range=(a,z)=>a+'~'+z;
 function amount(ref){const n=v(ref);if(n===null||n===undefined||n==='')return 0;if(!numeric(n)||n<0){errors.push(where+ref+': 거래 금액이 비수치 또는 음수입니다. 입금·출금 구분과 금액을 확인하세요.');return 0;}return n;}
 function check(ref,expected,description){const actual=v(ref);if(!numeric(actual)||!equal(actual,expected))errors.push(where+ref+': '+description+' 불일치 (원본 '+(numeric(actual)?format(actual):'미계산')+', 상세 합산 '+format(expected)+').');}
 for(const {col} of b.columns){
  const sum=(start,end)=>{let t=0;for(let r=start;r<=end;r++)t+=amount(col+r);return t;};
  const incoming=sum(b.header+1,b.inSubtotal-1),outgoing=sum(b.outgoing,b.outSubtotal-1);
  check(col+b.inSubtotal,incoming,'입금 소계 '+range(col+(b.header+1),col+(b.inSubtotal-1)));
  check(col+b.outSubtotal,outgoing,'출금 소계 '+range(col+b.outgoing,col+(b.outSubtotal-1)));
  check(col+b.net,incoming-outgoing,'입출금 합계');
  const opening=v(col+b.opening);
  if(!numeric(opening))errors.push(where+col+b.opening+': 전일잔액이 비어 있거나 숫자가 아닙니다.');
  else check(col+b.closing,opening+incoming-outgoing,'당일잔액');
  if(sheet.formula)for(const [r,start,end] of [[b.inSubtotal,b.header+1,b.inSubtotal-1],[b.outSubtotal,b.outgoing,b.outSubtotal-1]]){
   const f=sheet.formula(col+r);
   if(f){const normalized=String(f).replace(/[\s$]/g,'').toUpperCase();const m=normalized.match(/^=?SUM\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)$/);
    if(m&&(m[1]!==col||m[3]!==col||+m[2]!==start||+m[4]!==end))warnings.push(where+col+r+': 소계 수식 범위가 실제 거래 구간 '+col+start+':'+col+end+'와 다릅니다. 원본 수식을 확인하세요.');}
  }
 }
 return {errors,warnings};
}
