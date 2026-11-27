// Locate the workbook's business sections by their labels, not absolute rows.
const compact=v=>String(v??'').replace(/\s/g,'');
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function discoverWeeklyLayout(sheet){
 const v=sheet.value,cells=sheet.cells;
 const rows=[...new Set([...cells.keys()].map(ref=>+ref.match(/\d+$/)[0]))].sort((a,b)=>a-b);
 const find=predicate=>rows.find(predicate);
 const accountHeader=find(r=>compact(v(`E${r}`))==='주초잔액'&&compact(v(`H${r}`))==='주말잔액');
 const stockHeader=find(r=>compact(v(`D${r}`))==='보유주식수'&&compact(v(`G${r}`))==='금주총액');
 const summaryHeader=find(r=>r>stockHeader&&compact(v(`E${r}`))==='이전주'&&compact(v(`F${r}`))==='금주');
 if(!accountHeader||!stockHeader||!summaryHeader)return null;
 const unitRow=unit=>find(r=>r>accountHeader&&r<stockHeader&&compact(v(`I${r}`))===unit&&['E','H'].every(c=>finite(v(c+r))));
 const cash=unitRow('원화')??find(r=>r>accountHeader&&r<stockHeader&&compact(v(`B${r}`))==='소계');
 const eur=unitRow('유로'),gbp=unitRow('파운드');
 const group=find(r=>r>cash&&r<stockHeader&&compact(v(`B${r}`))==='가용현금및예금계');
 const foreign=find(r=>r>cash&&r<stockHeader&&/외화합계.*원화환산/.test(compact(v(`I${r}`))));
 const cashForeign=find(r=>r>foreign&&r<stockHeader&&(/원화\+외화합계/.test(compact(v(`I${r}`)))||compact(v(`B${r}`))==='합계'));
 const stockTotal=find(r=>r>stockHeader&&r<summaryHeader&&compact(v(`B${r}`))==='합계');
 const totalAssets=find(r=>r>stockTotal&&r<summaryHeader&&compact(v(`B${r}`))==='총자산');
 const summary=Object.fromEntries([['cash','현금'],['foreign','외화'],['stocks','주식'],['assets','자산총계']].map(([key,label])=>[key,find(r=>r>summaryHeader&&['B','C','D'].some(col=>compact(v(col+r))===label))]));
 if([cash,eur,gbp,group,foreign,cashForeign,stockTotal,totalAssets,...Object.values(summary)].some(r=>!r))return null;
 const accounts=rows.filter(r=>r>accountHeader&&r<cash&&String(v(`D${r}`)??'').replace(/\D/g,'').length>=6&&compact(v(`B${r}`))).map(row=>({row,currency:'KRW'}));
 if(!accounts.length)return null;
 const formula=ref=>{const c=cells.get(ref);return c?Array.from(c.children).find(n=>n.localName==='f')?.textContent||'':'';};
 const currencyRows=(row)=>{
  for(const col of ['H','F','G','E']){
   const refs=[...formula(col+row).matchAll(/\b[A-Z]+(\d+)\b/g)].map(m=>+m[1]).filter(r=>accounts.some(a=>a.row===r));
   if(refs.length)return new Set(refs);
  }
  return new Set();
 };
 const eurRows=currencyRows(eur),gbpRows=currencyRows(gbp);
 for(const a of accounts){const label=compact(v(`C${a.row}`))+' '+compact(v(`I${a.row}`));a.currency=gbpRows.has(a.row)||/GBP|파운드/i.test(label)?'GBP':eurRows.has(a.row)||/외화|EUR|유로/i.test(label)?'EUR':'KRW';}
 const fx=Object.fromEntries(['EUR','GBP'].map(currency=>[currency,accounts.filter(a=>a.currency===currency&&finite(v(`I${a.row}`))).at(-1)?.row]));
 if(!fx.EUR||!fx.GBP)return null;
 const stocks=rows.filter(r=>r>stockHeader&&r<stockTotal&&compact(v(`B${r}`)));
 const companies=['모비스','휴네시온','현대차'].map(name=>stocks.find(r=>compact(v(`B${r}`))===name));
 if(companies.some(r=>!r))return null;
 const check=find(r=>r>summary.assets&&r<=summary.assets+8&&['E','F','G'].every(col=>{const cell=cells.get(col+r);return cell?.getAttribute('t')==='b'||/ABS\(/i.test(formula(col+r));}));
 const subtotal={KRW:cash,EUR:eur,GBP:gbp};
 const required=[...accounts.map(a=>'H'+a.row),...rows.filter(r=>r>=cash&&r<=cashForeign&&finite(v('H'+r))).map(r=>'H'+r),...stocks.map(r=>'G'+r),'G'+stockTotal,'G'+totalAssets,...Object.values(summary).map(r=>'F'+r),...companies.map(r=>'D'+r)];
 return{accountHeader,accounts,subtotal,groupRows:{KRW:group,EUR:group+1,GBP:group+2},foreign,cashForeign,stockHeader,stocks,companies,stockTotal,totalAssets,summaryHeader,summary,fx,check,required};
}
