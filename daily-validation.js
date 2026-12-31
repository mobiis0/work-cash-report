// Daily ledger structure and reconciliation shared by rollover and report builder.
const compact=value=>String(value??'').replace(/\s/g,'');
const numeric=value=>typeof value==='number'&&Number.isFinite(value);
const equal=(a,b)=>Math.abs(a-b)<0.005;
const format=n=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:6}).format(n);
const unit=label=>/유로|EUR/i.test(label)?' EUR':/파운드|GBP/i.test(label)?' GBP':/달러|USD/i.test(label)?' USD':/엔화|JPY/i.test(label)?' JPY':/외환|외화/.test(label)?' (계좌 통화)':'원';
const sumPattern=/^=?SUM\(\s*(\$?[A-Z]+)(\$?\d+)\s*:\s*(\$?[A-Z]+)(\$?\d+)\s*\)$/i;
// Excel stores a shared formula only on its master cell. Translate simple subtotal SUM references respecting absolute anchors.
export function translateSharedSubtotal(formula,master,address){
 const m=String(formula).match(sumPattern),a=master.match(/^([A-Z]+)(\d+)$/),b=address.match(/^([A-Z]+)(\d+)$/);
 if(!m||!a||!b)return null;
 const colNum=s=>[...s].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
 const colName=n=>{let s='';for(;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
 const dc=colNum(b[1])-colNum(a[1]),dr=+b[2]-+a[2];
 const ref=(c,r)=>{const col=c.startsWith('$')?c:colName(colNum(c.toUpperCase())+dc),row=r.startsWith('$')?r:String(+r+dr);return col&&+row.replace('$','')>0?col+row:null;};
 const left=ref(m[1],m[2]),right=ref(m[3],m[4]);
 return left&&right?'SUM('+left+':'+right+')':null;
}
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
 if(outgoing!==expected)warnings.push(label+' ('+v('B'+dateRow)+'): 출금 표시 위치 오류. 기존 '+(outgoing?'B'+outgoing:'없음')+' / 정상 B'+expected+'. 실제 출금 거래 구간은 '+expected+'~'+(outSubtotal-1)+'행입니다. 거래 구간을 기준으로 소계와 잔액을 검증합니다.');
 return {header,inSubtotal,outgoing:expected,outSubtotal,net:opening-1,opening,closing,columns,dateRow,warnings,errors:[]};
}
export function validateDailyBlock(sheet,b){
 const errors=[],warnings=[],v=sheet.value,where=sheet.name+'!';
 const date=b.dateRow?v('B'+b.dateRow):null;
 const context=(ref,label)=>where+ref+(date?' ('+date+' / '+label+')':' ('+label+')');
 const range=(a,z)=>a+'~'+z;
 function amount(ref){const n=v(ref);if(n===null||n===undefined||n==='')return 0;if(!numeric(n)||n<0){errors.push(where+ref+': 거래 금액이 비수치 또는 음수입니다. 입금·출금 구분과 금액을 확인하세요.');return 0;}return n;}
 function check(ref,expected,description,label){const actual=v(ref),u=unit(label);if(!numeric(actual)||!equal(actual,expected))errors.push(context(ref,label)+': '+description+' 불일치. 기존 '+(numeric(actual)?format(actual)+u:'미계산')+', 정상 계산 '+format(expected)+u+', 차이(정상-기존) '+(numeric(actual)?format(expected-actual)+u:'확인 불가')+'. 원본 수정 후 다시 생성하세요.');}
 for(const {col,label=col} of b.columns){
  const sum=(start,end)=>{let t=0;for(let r=start;r<=end;r++)t+=amount(col+r);return t;};
  const incoming=sum(b.header+1,b.inSubtotal-1),outgoing=sum(b.outgoing,b.outSubtotal-1);
  check(col+b.inSubtotal,incoming,'입금 소계 '+range(col+(b.header+1),col+(b.inSubtotal-1)),label);
  check(col+b.outSubtotal,outgoing,'출금 소계 '+range(col+b.outgoing,col+(b.outSubtotal-1)),label);
  check(col+b.net,incoming-outgoing,'입출금 합계',label);
  const opening=v(col+b.opening);
  if(!numeric(opening))errors.push(where+col+b.opening+': 전일잔액이 비어 있거나 숫자가 아닙니다.');
  else check(col+b.closing,opening+incoming-outgoing,'당일잔액',label);
  if(sheet.formula)for(const [r,start,end] of [[b.inSubtotal,b.header+1,b.inSubtotal-1],[b.outSubtotal,b.outgoing,b.outSubtotal-1]]){
   const f=sheet.formula(col+r);
   if(f){const normalized=String(f).replace(/[\s$]/g,'').toUpperCase();const m=normalized.match(/^=?SUM\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)$/);
    if(m&&(m[1]!==col||m[3]!==col||+m[2]!==start||+m[4]!==end)){
     const expected=r===b.inSubtotal?incoming:outgoing,actual=v(col+r),u=unit(label);
     const missing=m[1]===col&&m[3]===col?Array.from({length:end-start+1},(_,i)=>start+i).filter(i=>i<+m[2]||i>+m[4]):[];
     const spans=[];for(const i of missing){const last=spans.at(-1);if(last&&i===last[1]+1)last[1]=i;else spans.push([i,i]);}
     const omitted=missing.length?' 누락 범위 '+spans.map(([a,z])=>col+a+(a===z?'':':'+col+z)).join(', ')+' (누락 금액 '+format(missing.reduce((n,i)=>n+amount(col+i),0))+u+').':'';
     const recalculable=m[1]===col&&m[3]===col&&+m[2]>=start&&+m[4]<=end&&+m[2]<=+m[4];
     const oldSum=recalculable?sum(+m[2],+m[4]):null;
     const diff=numeric(actual)?expected-actual:null;
     const stale=oldSum!==null&&numeric(actual)&&!equal(oldSum,actual);
     if(stale)errors.push(context(col+r,label)+': 원본 저장값 '+format(actual)+u+'과 기존 수식 재계산 결과 '+format(oldSum)+u+'이 다릅니다. Excel에서 수식을 수정하고 재계산 후 저장하세요.');
     warnings.push(context(col+r,label)+': '+(r===b.inSubtotal?'입금':'출금')+' 소계 수식 범위 오류. 기존 '+(String(f).startsWith('=')?f:'='+f)+' / 정상 =SUM('+col+start+':'+col+end+').'+omitted+(oldSum!==null&&stale?' 기존 수식 재계산 '+format(oldSum)+u+'.':'')+' 기존 소계 '+(numeric(actual)?format(actual)+u:'미계산')+' / 정상 소계 '+format(expected)+u+' / 차이(정상-기존) '+(diff===null?'확인 불가':format(diff)+u)+'. '+(diff!==null&&equal(diff,0)&&!stale?'현재 소계 금액 차이 없음.':'금액 확인 필요.'));
    }}
  }
 }
 return {errors,warnings};
}

