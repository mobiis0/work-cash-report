import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverWeeklyLayout} from '../weekly-layout.js';
function fixture(count,shift=0){
 const values={},formulas={},put=(r,data)=>{for(const [col,value] of Object.entries(data))values[col+(r+shift)]=value;};
 const header=5,sub=6+count,group=sub+3,foreign=sub+6,combined=sub+7,stockHeader=sub+10,stockTotal=stockHeader+5,summaryHeader=stockHeader+10;
 put(header,{E:'주초잔액',H:'주말잔액'});
 for(let i=0;i<count;i++)put(6+i,{B:'신한은행',C:[4,13,14].includes(i)?'외화':'예금',D:'12345678'+String(i).padStart(4,'0'),E:10,H:10,I:i===13?1500:i===14?1800:''});
 for(const [i,unit] of ['원화','유로','파운드'].entries())put(sub+i,{B:i===0?'소계':'',I:unit,E:10,H:10});
 formulas['H'+(sub+1+shift)]=`H${10+shift}+H${19+shift}`;formulas['H'+(sub+2+shift)]=`H${20+shift}`;
 put(group,{B:'가용 현금 및 예금 계',H:10});put(foreign,{I:'외화합계 (원화환산)',H:10});put(combined,{B:'합계',I:'원화+외화 합계',H:10});
 put(stockHeader,{D:'보유주식수',G:'금주 총액'});
 for(const [i,name]of ['모비스','휴네시온','현대차','NH투자증권'].entries())put(stockHeader+i+1,{B:name,D:i<3?2:null,G:10});
 put(stockTotal,{B:'합 계',G:40});put(stockTotal+1,{B:'총 자산',G:100});put(summaryHeader,{E:'이전주',F:'금주'});
 for(const [i,label]of ['현금','외화','주식','자산 총계'].entries())put(summaryHeader+i+1,{D:label,F:10});
 const cells=new Map(Object.keys(values).map(ref=>[ref,{children:formulas[ref]?[{localName:'f',textContent:formulas[ref]}]:[],getAttribute:()=>null}]));
 return{value:ref=>values[ref]??null,cells};
}
for(const count of [18,19,20,25])test(`detects ${count} account rows without a fixed template length`,()=>{
 const layout=discoverWeeklyLayout(fixture(count));assert.ok(layout);assert.equal(layout.accounts.length,count);assert.equal(layout.subtotal.KRW,6+count);assert.equal(layout.companies[0],17+count);assert.equal(layout.summary.assets,30+count);
 assert.deepEqual(layout.accounts.filter(a=>a.currency!=='KRW').map(a=>[a.row,a.currency]),[[10,'EUR'],[19,'EUR'],[20,'GBP']]);
});
test('section labels still work after rows are inserted above the bank table',()=>{
 const layout=discoverWeeklyLayout(fixture(19,3));assert.equal(layout.accounts.length,19);assert.equal(layout.accounts[0].row,9);assert.equal(layout.summary.assets,52);
});
test('does not interpret a missing section as zero-valued data',()=>{
 const f=fixture(19);f.value=()=>null;assert.equal(discoverWeeklyLayout(f),null);
});
