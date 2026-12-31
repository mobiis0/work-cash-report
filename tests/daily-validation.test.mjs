import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveDailyBlock,validateDailyBlock,translateSharedSubtotal} from '../daily-validation.js';
const setup=(missing=0)=>{
 const values={B1:'2026-01-01',C4:'소계',C9:'소계',E4:0,E9:0,E10:0,E11:100,E12:100,E5:missing,M4:0,M9:0,M10:0,M11:100,M12:100};
 const formulas={E4:'SUM(E3:E3)',E9:'SUM(E7:E8)',M4:'SUM(M3:M3)',M9:translateSharedSubtotal('SUM(E7:E8)','E9','M9')};
 const sheet={name:'테스트',value:r=>values[r]??null,formula:r=>formulas[r]};
 const block=resolveDailyBlock(sheet,{header:2,opening:11,closing:12,outgoing:5,columns:[{col:'E',label:'은행'},{col:'M',label:'외환(유로)'}],dateRow:1,limit:13});
 return validateDailyBlock(sheet,block);
};
test('shared SUM translates relative and anchored references',()=>{
 assert.equal(translateSharedSubtotal('SUM(E7:E8)','E9','M9'),'SUM(M7:M8)');
 assert.equal(translateSharedSubtotal('SUM($E7:E$8)','E9','G11'),'SUM($E9:G$8)');
});
test('zero-impact range defect gives date, account, old/new formula, amount and difference',()=>{
 const {errors,warnings}=setup();assert.equal(errors.length,0);assert.equal(warnings.length,2);
 assert.match(warnings[0],/2026-01-01.*은행.*기존 =SUM\(E7:E8\).*정상 =SUM\(E5:E8\).*누락 범위 E5:E6.*누락 금액 0원.*차이\(정상-기존\) 0원.*현재 소계 금액 차이 없음/);
 assert.match(warnings[1],/0 EUR/);
});
test('nonzero omitted amount blocks rollover and gives exact difference',()=>{
 const {errors,warnings}=setup(25);assert.equal(errors.length,3);assert.match(errors[0],/차이\(정상-기존\) 25원/);assert.match(warnings[0],/누락 금액 25원.*차이\(정상-기존\) 25원/);
});
test('even a one-cent discrepancy is detected',()=>assert(setup(0.01).errors.length>0));
