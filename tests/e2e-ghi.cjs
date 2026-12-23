const {chromium,devices}=require('playwright'),assert=require('assert'),fs=require('fs');
// BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e-ghi.cjs : form ghi khoản, máy tính, vay nợ từng khoản, định kỳ
const D=process.env.OUT||'/tmp/so-thu-chi-e2e-ghi/',BASE=process.env.BASE||'http://localhost:8154/app/';fs.mkdirSync(D,{recursive:true});
const iso=(n=0)=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`},vn=s=>s.split('-').reverse().join('/');
(async()=>{const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,serviceWorkers:'block'}),p=await c.newPage();p.setDefaultTimeout(4000);
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
let accept=true,asked='';p.on('dialog',d=>{asked=d.message();return accept?d.accept():d.dismiss()});
await p.goto(BASE);await p.waitForSelector('text=Thêm nguồn tiền');
const T=()=>p.locator('dialog').last(),act=(a,x='')=>T().locator(`[data-act=${a}]${x}`),save=async()=>{await p.waitForTimeout(80);const k=T().locator('.kpad.up .done');if(await k.count()){await k.click();await p.waitForTimeout(250);if(await k.count()){await p.evaluate(()=>document.activeElement.blur());await p.waitForTimeout(250)}}await act('save').click();await p.waitForTimeout(120)},close=async()=>{await act('close').click();if(await p.locator('.ask').count())await p.click('.ask [data-ask=yes]')},bad=()=>T().locator('.bad-in').innerText(),yes=async()=>{await p.click('.ask [data-ask=yes]');await p.waitForTimeout(120)},F=k=>T().locator(`[data-f=${k}]`),chi=async()=>{const d=T().locator('#more');if(!await d.evaluate(e=>e.open))await d.locator('summary').click()},toast=()=>p.locator('#toast').innerText();
const shot=(n,full)=>full?T().evaluate(e=>{e.style.height='auto';e.style.minHeight='100%'}).then(()=>p.screenshot({path:D+n+'.png'})):p.screenshot({path:D+n+'.png'});
const db=()=>p.evaluate(async()=>{const {S}=await import(new URL('js/db.js',document.baseURI));return Object.fromEntries(Object.entries(S).map(([k,m])=>[k,[...m.values()]]))});
const put=ops=>p.evaluate(async o=>{const {save}=await import(new URL('js/core.js',document.baseURI));return save(o)},ops);
const wide=async()=>{for(const w of [320,390]){await p.setViewportSize({width:w,height:664});assert(await p.evaluate(()=>[...document.querySelectorAll('dialog')].at(-1).scrollWidth<=innerWidth),'tràn '+w)}};
const small=()=>T().evaluate(d=>[...d.querySelectorAll('button,select,input:not([type=checkbox])')].filter(x=>x.offsetParent&&x.getBoundingClientRect().height<43.5).map(x=>x.outerHTML.slice(0,90)));
await put([['sources','put',{id:'cash',name:'Tiền mặt',kind:'cash',order:1}],['sources','put',{id:'bank',name:'Ngân hàng Mẫu',kind:'bank',order:2}],['counts','put',{id:'c0',date:iso(-200),items:{cash:20000000,bank:50000000}}]]);
// T11 máy tính
await p.click('.add');const A=F('amount');await A.pressSequentially('1250000');assert.equal(await A.inputValue(),'1.250.000');await A.press('Backspace');assert.equal(await A.inputValue(),'125.000');
const op=async o=>{if(!await p.locator('.kpad.up').count())await F('amount').click();await T().locator(`[data-n="${o}"]`).click()};
await op('+');assert.equal(await p.evaluate(()=>document.activeElement.dataset.f),'amount');await A.pressSequentially('25000');await op('×');await op('÷');await op('×');await A.pressSequentially('2');assert.equal(await A.inputValue(),'125.000 + 25.000 × 2');assert.equal(await T().locator('output').innerText(),'= 175.000 đ');
await wide();await shot('may-tinh');assert.deepEqual(await small(),[]);
await T().locator('.seg >> text=Thu').first().click();assert.equal(await F('amount').inputValue(),'125.000 + 25.000 × 2');await T().locator('.seg >> text=Chi').first().click();
await op('−');await F('src').selectOption('cash');await F('cat').selectOption('out-0');await save();assert.match(await bad(),/còn dở/);
await F('amount').press('End');await F('amount').press('Backspace');await op('÷');await F('amount').pressSequentially('0');assert.match(await T().locator('output').innerText(),/chia được cho 0/);await save();assert.match(await bad(),/chia được cho 0/);
await F('amount').fill('100000/3');await op('ok');assert.equal(await F('amount').inputValue(),'33.333');assert.equal(await T().locator('output').innerText(),'');
await F('amount').fill('100000+20000');
// T12 với ai; Lưu tự tính biểu thức còn chờ
await chi();await F('person').fill('Lan <i>');await F('note').fill('Phở sáng');await F('date').fill(iso(-3));await save();
let d=await db();assert.equal(d.txns.length,1);assert.equal(d.txns[0].amount,120000);assert.equal(d.txns[0].person,'Lan <i>');assert.equal(d.txns[0].amountExpr,undefined);
await p.click('nav button[data-k=book]');await p.locator('#find').pressSequentially('lan');assert.match(await p.innerText('#book'),/với Lan <i> · Phở sáng/);
// T9 nhân bản
await p.click('#book [data-act=tx]');await wide();await act('dup').click();assert.equal(await p.locator('dialog').count(),1);assert.equal(await T().locator('h2').innerText(),'Ghi khoản mới');assert.equal(await F('date').inputValue(),iso());assert.equal(await F('person').inputValue(),'Lan <i>');await close();assert.equal((await db()).txns.length,1);
await p.click('#book [data-act=tx]');await F('note').fill('đang sửa dở');await act('dup').click();assert.equal(await p.locator('dialog').count(),2);await save();assert.equal(await F('note').inputValue(),'đang sửa dở');await close();
d=await db();assert.equal(d.txns.length,2);assert.equal(d.txns.filter(t=>t.date===iso()&&t.amount===120000).length,1);assert.equal(new Set(d.txns.map(t=>t.id)).size,2);
await p.locator('#find').fill('');
// T23 vay nợ từng khoản
const t=(id,type,amount,n,x={})=>['txns','put',{id,type,amount,date:iso(n),src:'cash',person:'An',note:'',excl:false,t:n,...x}];
await put([t('l1','lend',5000000,-90,{note:'sửa xe'}),t('l2','lend',2000000,-60),t('p1','collect',500000,-50),t('b1','borrow',900000,-40,{person:'Bình'}),t('z1','lend',100000,-40,{person:'Chi'}),t('z2','collect',100000,-30,{person:'chi'})]);
const total=async()=>p.evaluate(async()=>{const L=await import(new URL('js/logic.js',document.baseURI)),{all}=await import(new URL('js/db.js',document.baseURI));return L.debts(all('txns')).find(x=>x.name.startsWith('An')).theyOwe});
await p.click('nav button[data-k=more]');await p.click('main [data-act=debts]');let x=await T().innerText();assert(!x.includes('Lan'));assert(x.includes('6.500.000 đ'));assert(x.includes('Đã trả hết (1 người)'));await wide();await shot('vay-no');assert.deepEqual(await small(),[]);
await act('person','[data-name="An"]').click();x=await T().innerText();assert.match(x,/Đã trừ 500.000 đ từ 1 lần trả chưa rõ trả cho khoản nào/);
await act('settle','[data-loan=l1]').click();assert.equal(await F('amount').inputValue(),'5.000.000');assert.equal(await F('person').inputValue(),'An');assert.equal(await F('loan').inputValue(),'l1');await wide();
await F('person').fill('Bình');assert.equal(await F('loan').count(),0);await F('person').fill('an');assert.equal(await F('loan').inputValue(),'l1');await F('amount').fill('1500000');await save();
assert.match(await T().innerText(),/Đã trả\s*1.500.000 đ/);assert.equal(await total(),5000000);
await act('attach').click();await save();assert.match(await bad(),/Chọn khoản/);await F('loan').selectOption('l2');await save();x=await T().innerText();assert(!x.includes('chưa rõ trả')&&!x.includes('Chưa rõ trả cho khoản nào'));assert.equal(await total(),5000000);
await act('settle','[data-loan=l2]').click();assert.equal(await F('amount').inputValue(),'1.500.000');await F('amount').fill('1700000');await save();assert.match(await p.innerText('.ask'),/chỉ còn 1.500.000 đ/);await yes();assert.match(await T().innerText(),/Trả dư\s*200.000 đ/);await wide();await T().evaluate(e=>e.scrollTop=0);await shot('vay-no-an');assert.deepEqual(await small(),[]);
await p.emulateMedia({colorScheme:'dark'});await shot('vay-no-an-toi');await p.emulateMedia({colorScheme:'light'});
// đổi tên người ở khoản gốc: từ chối thì không đổi gì, đồng ý thì đổi cả lần trả
accept=false;await act('tx','[data-id=l1]').click();await F('person').fill('Anh Tư');await save();assert.match(asked,/1 lần trả/);assert.equal(await p.locator('dialog').count(),3);assert.equal((await db()).txns.find(t=>t.id==='l1').person,'An');
accept=true;await save();d=await db();assert.equal(d.txns.find(t=>t.id==='l1').person,'Anh Tư');assert.equal(d.txns.find(t=>t.loan==='l1').person,'Anh Tư');
await close();await act('person','[data-name="Anh Tư"]').click();
// đổi loại thì bỏ gắn; xoá thì bỏ gắn và hoàn tác được
await act('tx','[data-id=l1]').click();await act('del').click();await p.waitForTimeout(120);d=await db();assert(!d.txns.some(t=>t.id==='l1'||t.loan==='l1'));assert.match(await T().innerText(),/Chưa có khoản vay nào để chọn/);await p.click('#toast button');await p.waitForTimeout(120);d=await db();assert.equal(d.txns.filter(t=>t.loan==='l1').length,1);
await act('tx','[data-id=l1]').click();await T().locator('.seg >> text=Đi vay').click();await save();d=await db();assert.equal(d.txns.find(t=>t.id==='l1').type,'borrow');assert(!d.txns.some(t=>t.loan==='l1'));await close();
// bấm từ người có đúng một khoản mở: chọn sẵn, nhìn thấy được
await act('settle','[data-name="Bình"]').click();assert.equal(await F('loan').inputValue(),'b1');await close();await close();
// T24, K3, K4
const rule=(id,x)=>['recurring','put',{id,type:'out',amount:300000,src:'bank',cat:'out-3',note:id,every:1,unit:'week',done:0,start:iso(-15),paused:false,...x}];
await put([rule('điện',{times:3}),rule('cũ',{start:iso(-400),unit:'year'}),rule('hết',{until:iso(-20),start:iso(-20),done:1})]);
await p.click('main [data-act=recurring]');x=await T().innerText();assert.match(x,/Đã kết thúc[\s\S]*hết/);assert.match(x,/sau kỳ này còn 2 kỳ tới hạn/);assert.match(x,/còn 3 kỳ/);await wide();await shot('dinh-ky');assert.deepEqual(await small(),[]);
await p.setViewportSize({width:320,height:568});await p.emulateMedia({colorScheme:'dark'});await shot('dinh-ky-320-toi');await p.emulateMedia({colorScheme:'light'});await p.setViewportSize({width:390,height:664});
const R=async()=>(await db()).recurring.find(r=>r.note==='điện'),q='[data-id="điện"]',n0=(await db()).txns.length;
await act('edit',q).click();assert.equal(await F('amount').inputValue(),'300.000');assert.equal(await F('date').inputValue(),iso(-15));await wide();await shot('thay-doi');await close();assert.equal((await R()).done,0);assert.equal((await db()).txns.length,n0);
await act('edit',q).click();await F('amount').fill('345000');await save();assert.match(await toast(),/Đã ghi ngày/);d=await db();assert.equal(d.txns.length,n0+1);assert.equal(d.txns.find(t=>t.amount===345000).date,iso(-15));assert.equal((await R()).done,1);assert.equal((await R()).amount,300000);
await p.click('#toast button');await p.waitForTimeout(120);assert.equal((await R()).done,0);assert.equal((await db()).txns.length,n0);
await act('post',q).dblclick();await p.waitForTimeout(700);assert.equal((await R()).done,1,'chạm đúp chỉ ghi một kỳ');assert.equal((await db()).txns.length,n0+1);assert.match(await T().innerText(),new RegExp('Kỳ '+vn(iso(-8))));
await act('skip',q).click();await p.waitForTimeout(700);assert.equal((await R()).done,2);await p.click('#toast button');await p.waitForTimeout(700);assert.equal((await R()).done,1);await act('skip',q).click();await p.waitForTimeout(700);
await act('post',q).click();await p.waitForTimeout(700);d=await db();assert.deepEqual(d.txns.filter(t=>t.note==='điện').map(t=>t.date).sort(),[iso(-15),iso(-1)]);assert.equal(await act('post',q).count(),0);assert.match(await T().innerText(),/Đã kết thúc[\s\S]*điện/);
await act('rule',q).click();await F('note').fill('điện');await save();assert.equal(await p.locator('dialog').count(),1,'sửa được khoản đã kết thúc');assert.equal((await R()).times,3);
await act('rule',q).click();await F('left').fill('2');assert.equal(await T().locator('.ahead li').count(),2);await save();assert.equal((await R()).times,5);
await T().locator('.btn[data-act=rule]').click();await F('next').fill('2027-01-31');assert.equal(await T().locator('.ahead li').count(),6);assert.match(await T().locator('.ahead').innerText(),/28\/02\/2027/);await T().locator('.seg >> text=Đến ngày').click();await F('until').fill('2027-01-01');assert.match(await T().locator('.ahead').innerText(),/phải từ ngày kỳ tới/);await F('until').fill('2027-04-30');assert.equal(await T().locator('.ahead li').count(),4);
await F('amount').fill('2000000/4');await F('src').selectOption('bank');await F('cat').selectOption('out-3');await F('person').fill('Chủ nhà');await wide();await T().locator('.ahead').scrollIntoViewIfNeeded();await shot('sua-dinh-ky');assert.deepEqual(await small(),[]);await save();d=await db();const nr=d.recurring.find(r=>r.person==='Chủ nhà');assert.equal(nr.amount,500000);assert.equal(nr.until,'2027-04-30');assert.equal(nr.end,undefined);await close();
// bản sao lưu cũ và mới đều hợp lệ
const ok=await p.evaluate(async()=>{const B=await import(new URL('js/backup.js',document.baseURI)),{S,STORES,all,replaceAll}=await import(new URL('js/db.js',document.baseURI));const mk=()=>JSON.parse(JSON.stringify({app:'so-thu-chi',version:1,...Object.fromEntries(STORES.map(s=>[s,all(s)]))}));const by=(a,b)=>a.id<b.id?-1:1,n=mk(),o=mk(),bad=mk();o.txns.forEach(t=>delete t.loan);o.recurring.forEach(r=>{delete r.until;delete r.times});bad.recurring[0].times=-1;const r=[B.validBackup(n),B.validBackup(o),B.validBackup(bad)];await replaceAll(n);return [...r,JSON.stringify(mk().txns.sort(by))===JSON.stringify(n.txns.sort(by))]});assert.deepEqual(ok,[true,true,false,true]);
// 10.000 khoản
await put(Array.from({length:10000},(_,i)=>t('m'+i,i%3?'collect':'lend',10000+i,-i%700,{person:'Người '+i%50,loan:i%3?'m'+(i-i%3):undefined})));
const ms=await p.evaluate(async()=>{const {ACT}=await import(new URL('js/core.js',document.baseURI));const go=f=>{const a=performance.now();f();document.body.offsetHeight;return Math.round(performance.now()-a)};const r={debts:go(()=>ACT.debts({}))};r.person=go(()=>document.querySelector('dialog:last-of-type [data-act=person]').click());r.form=go(()=>ACT.add({type:'collect'}));const i=[...document.querySelectorAll('dialog')].at(-1).querySelector('[data-f=person]');i.value='Người 7';r.type=go(()=>i.dispatchEvent(new Event('input',{bubbles:true})));return r});
console.log('10.000 khoản, ms:',ms);assert(Object.values(ms).every(v=>v<500));
assert.deepEqual(errs.filter(e=>!e.includes("'waiting'")),[]); // service worker bị chặn trong bài thử này
console.log('ĐẠT');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
