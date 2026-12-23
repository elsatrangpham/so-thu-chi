const {chromium,devices}=require('playwright'),assert=require('assert'),fs=require('fs');
// Bộ lọc, khoảng thời gian, số dư và chọn nhiều khoản ở tab Sổ. BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e-so.cjs
const D=(process.env.OUT||'/tmp/so-thu-chi-e2e/'),BASE=process.env.BASE||'http://localhost:8123/app/';fs.mkdirSync(D,{recursive:true});
const NOW='2026-12-22';
(async()=>{const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined}),p=await c.newPage();p.setDefaultTimeout(4000);
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));let dlg='';p.on('dialog',d=>{dlg=d.message();d.accept()});
await p.clock.setFixedTime(new Date(NOW+'T10:00:00'));await p.goto(BASE);
await p.evaluate(async()=>{const {commit}=await import('./js/db.js'),L=await import('./js/logic.js'),o=[],put=(s,v)=>o.push([s,'put',v]);
 ['Tiền mặt','Vietcombank','Momo'].forEach((name,i)=>put('sources',{id:'s'+i,name,kind:'cash',hidden:false,order:i}));
 put('counts',{id:'c1',date:'2026-11-30',items:{s0:2000000,s1:20000000}});put('counts',{id:'c2',date:'2026-12-10',items:{s0:1500000,s1:19000000,s2:300000}});
 let k=0;const t=(type,amount,date,src,x={})=>put('txns',{id:'t'+k,t:k++,type,amount,date,src,excl:false,note:'',...x});
 t('out',50000,'2026-12-20','s0',{cat:'out-0',note:'Phở bò'});t('out',45000,'2026-12-20','s0',{cat:'out-1',note:'cà phê'});t('in',15000000,'2026-12-15','s1',{cat:'in-0'});t('xfer',1000000,'2026-12-16','s1',{dst:'s0'});
 t('lend',300000,'2026-12-17','s0',{person:'An'});t('collect',100000,'2026-12-18','s0',{person:'An',loan:'t4'});t('out',99000,'2026-12-03','s0',{cat:'out-4',excl:true});t('out',70000,'2026-12-24','s2',{cat:'out-0'});
 for(let i=0;i<10000;i++)t(i%10?'out':'in',(i%90+10)*1000,L.addDays('2026-11-29',-(i%1400)),null,{cat:i%10?'out-'+i%9:'in-0',note:'cũ '+i,imp:'x'});await commit(o);});
await p.reload();await p.click('nav button[data-k=book]');assert.equal(await p.locator('.cal').count(),0,'lịch ẩn sẵn');await p.click('[aria-label="Hiện lịch"]');
const tapSave=async()=>{const k=p.locator('dialog').last().locator('.kpad.up .done');if(await k.count()){await k.click();await p.waitForFunction(()=>!document.querySelector('.kpad.up'))}await p.locator('dialog').last().locator('[data-act=save]').click()}; // bàn phím tiền đang che nút ở đáy thì bấm Xong trước, như người dùng
const T=()=>p.locator('dialog').last(),book=()=>p.innerText('#book'),shot=n=>p.screenshot({path:D+n+'.png'}),closed=()=>p.waitForFunction(()=>!document.querySelector('dialog')),save=async()=>{await tapSave();await closed();await p.waitForTimeout(60)},toast=()=>p.innerText('#toast'),src=async v=>{await p.click('[data-act=filterForm]');await T().locator('[data-f=src]').selectOption(v);await save()},n=async f=>(await p.evaluate(async()=>{const {S}=await import('./js/db.js');return [...S.txns.values()]})).filter(new Function('t','return '+f)).length;
const per=v=>p.locator('select[data-ch=month]').selectOption(v),top=()=>p.evaluate(()=>scrollTo(0,0)),fits=async()=>{for(const w of [390,320]){await p.setViewportSize({width:w,height:664});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('dialog')].every(d=>d.scrollWidth<=innerWidth)),'tràn ở '+w)}await p.setViewportSize({width:390,height:664})};
// mặc định: tháng, lịch, đầu kỳ, hôm nay
assert.equal(await p.locator('select[data-ch=month] option:checked').innerText(),'Tháng 12/2026');
let x=await book();assert(/Số dư\s*đầu kỳ\s*22\.000\.000 đ →\s*hôm nay\s*35\.505\.000 đ/.test(x),x);// 2tr + 20tr
// 10/12: 1,5+19+0,3 = 20,8tr; +15tr -300k +100k -95k = 35,505tr
assert((await p.innerText('.bal')).includes('35.505.000 đ'),await p.innerText('.bal'));assert(x.includes('Momo 10/12/2026'));assert(/Chủ Nhật, 20\/12\s*−95\.000 đ/.test(x),x);assert.equal(await p.locator('#book .day small').count(),0);
await shot('so1');await fits();await p.setViewportSize({width:320,height:568});await shot('so1-320');await p.setViewportSize({width:390,height:664});
await p.click('nav button[data-k=home]');assert((await p.innerText('.hero')).includes('35.505.000 đ'));await p.click('nav button[data-k=book]');
// một nguồn: lọc trong màn Lọc, có số dư từng ngày, bấm × trên thẻ là bỏ
await src('s0');x=await book();assert(/Chủ Nhật, 20\/12\s*Số dư 2\.205\.000 đ/.test(x)&&/Thứ Năm, 17\/12\s*Số dư 2\.200\.000 đ\s*Vay nợ −300\.000 đ/.test(x),x);assert.equal(await p.locator('.fil button').count(),1);await shot('so1-nguon');await p.click('.fil [data-k=src]');assert.equal(await p.locator('.fil,[data-act=filterForm][aria-pressed=true],#book .day small').count(),0);
await src('s2');x=await book();assert(x.includes('Số dư chỉ có từ 10/12/2026')&&x.includes('chưa có'),x);await src('');
// khoảng thời gian
await per('u:week');assert.equal(await p.locator('select[data-ch=month] option:checked').innerText(),'21/12 – 27/12/2026');assert.equal(await p.locator('.cal,[data-act=calToggle]').count(),0);assert.equal(await p.locator('#book .day').count(),1);await fits();
await p.click('[data-act=month][data-n="-1"]');assert.equal(await p.locator('#book .day').count(),5);await shot('so2');await per('2026-12-21');assert.equal(await p.locator('#book .day').count(),1);
await p.click('[data-act=month][data-n="1"]');await p.setViewportSize({width:320,height:568});assert.equal(await p.locator('select[data-ch=month] option:checked').innerText(),'28/12/26 – 03/01/27');await shot('so2-320');await p.setViewportSize({width:390,height:664});await p.click('[data-act=month][data-n="-1"]');
for(const [u,l] of [['quarter','Quý 4/2026'],['year','Năm 2026'],['day','22/12/2026'],['all','Tất cả']]){await per('u:'+u);assert.equal(await p.locator('select[data-ch=month] option:checked').innerText(),l)}
assert((await book()).includes('Đang hiện 400 trên 10.008 khoản'));let t0=Date.now();await p.evaluate(async()=>{const {render}=await import('./js/core.js');render()});console.log('vẽ sổ "Tất cả" 10.008 khoản, ms',Date.now()-t0);
await per('u:custom');await T().locator('[data-f=from]').fill('2026-12-20');await T().locator('[data-f=to]').fill('2026-12-01');await tapSave();assert((await T().locator('.bad-in').innerText()).includes('trước ngày kết thúc'));await T().locator('[data-f=from]').fill('2026-12-01');await T().locator('[data-f=to]').fill('2026-12-10');await save();assert.equal(await p.locator('#book .day').count(),1);
await per('u:custom');await T().locator('[data-act=close]').click();assert.equal(await p.locator('select[data-ch=month] option:checked').innerText(),'01/12 – 10/12/2026');
await p.click('text=Về xem theo tháng');await p.waitForSelector('.cal');
// lịch và dấu +
await p.click('.cal [data-date="2026-12-20"]');assert.equal(await p.locator('#book .day').count(),1);await p.click('.add');assert.equal(await T().locator('[data-f=date]').inputValue(),'2026-12-20');await T().locator('[data-act=close]').click();await p.click('text=Xem cả tháng');
// lọc kỹ
await p.click('[data-act=filterForm]');await shot('so3');await fits();await T().locator('[data-f=type]').selectOption('out');await T().locator('[data-f=cat]').selectOption('out-0');await T().locator('[data-f=min]').fill('60000');await T().locator('[data-f=max]').fill('50000');await tapSave();assert((await T().locator('.bad-in').innerText()).includes('nhỏ hơn'));
await T().locator('[data-f=min]').fill('10000');await save();assert.equal(await p.locator('#book .row').count(),1);assert.equal(await p.locator('.fil button').count(),4);assert.equal(await p.locator('.bal').count(),0);
await p.click('.fil [data-k=amount]');assert.equal(await p.locator('#book .row').count(),2);await p.click('.fil .all');assert.equal(await p.locator('.fil').count(),0);
await p.click('[data-act=filterForm]');await T().locator('[data-f=person]').selectOption('An');await save();assert.equal(await p.locator('#book .row').count(),2);await p.click('.fil [data-k=person]');
await p.click('[data-act=filterForm]');await T().locator('[data-f=excl]').check();await T().locator('[data-f=note]').fill('');await save();assert.equal(await p.locator('#book .row').count(),1);await p.click('.fil [data-k=excl]');
await p.click('[data-act=filterForm]');await T().locator('[data-f=src]').selectOption('?');await T().locator('[data-f=from]').fill('2026-10-01');await T().locator('[data-f=to]').fill('2026-11-29');await T().locator('[data-f=cat]').selectOption('out-1');await T().locator('[data-f=note]').fill('CU');await save();
assert.equal(await p.locator('select[data-ch=month]').count(),0);await p.setViewportSize({width:320,height:568});await shot('so4-320');await p.setViewportSize({width:390,height:664});await shot('so4');await fits();await p.locator('#find').fill('zzz');assert((await p.innerText('#page')).includes('khoảng ngày của bộ lọc'));await p.locator('#find').fill('');await p.click('.fil .all');assert.equal(await p.locator('.fil,[data-act=filterForm][aria-pressed=true]').count(),0);
// chọn nhiều: chọn hết vượt 400 dòng, gán nguồn, hoàn tác
await per('u:all');await src('?');assert((await book()).includes('Gán nguồn cho 10000 khoản'));
await p.click('[data-act=selMode]');assert(await p.locator('[data-act=bulkDel]').isDisabled());await p.locator('#book .row').first().click();assert((await p.innerText('.selbar')).includes('Đã chọn 1 khoản'));await top();await shot('so5');await fits();
await p.click('text=Chọn hết 10.000');t0=Date.now();await p.click('[data-act=bulkSrc]');await T().locator('[data-f=src]').selectOption('s0');assert((await T().innerText()).includes('Sẽ đổi 10.000 khoản'));await save();console.log('đổi nguồn 10.000 khoản, ms',Date.now()-t0);
assert((await toast()).includes('Đã đổi nguồn 10.000 khoản'));assert.equal(await n('!t.src'),0);await p.click('#toast button');await p.waitForFunction(async()=>{const {S}=await import('./js/db.js');return [...S.txns.values()].filter(t=>!t.src).length===10000});
await src('');await per('u:month');
// tháng 12: 8 khoản
await p.click('[data-act=pickAll]');await p.click('[data-act=bulkCat]');await T().locator('[data-f=cat]').selectOption('out-2');x=await T().innerText();assert(x.includes('Sẽ đổi 4 khoản')&&x.includes('Bỏ qua 4 khoản'),x);await shot('so6');await fits();await save();assert.equal(await n("t.cat==='out-2'&&!t.imp"),4);assert.equal(await n("t.type==='in'&&t.cat==='out-2'"),0);await p.click('#toast button');await p.waitForTimeout(100);assert.equal(await n("t.cat==='out-2'&&!t.imp"),0);
await p.click('[data-act=pickAll]');await p.click('[data-act=bulkSrc]');await T().locator('[data-f=src]').selectOption('s0');x=await T().innerText();assert(x.includes('Bỏ qua 1 khoản'),x);await T().locator('[data-act=close]').click();
await p.click('[data-act=bulkExcl]');x=await T().innerText();assert(x.includes('Sẽ đổi 4 khoản. 1 khoản vốn đã đúng. Bỏ qua 3'),x);await save();assert.equal(await n('t.excl'),5);await p.click('#toast button');await p.waitForTimeout(100);assert.equal(await n('t.excl'),1);
// xoá khoản vay gốc: khoản thu nợ được giữ, bỏ gắn, hoàn tác đủ
await p.click('#book [data-id=t4]');await p.click('[data-act=bulkDel]');await p.waitForTimeout(100);assert(/Xoá 1 khoản/.test(dlg)&&/1 khoản trả nợ/.test(dlg),dlg);assert.equal(await n("t.id==='t4'||t.loan"),0);await shot('so7');await p.click('#toast button');await p.waitForTimeout(100);assert.equal(await n("t.id==='t4'||t.loan==='t4'"),2);
// lọc đổi thì khoản không còn hiện bị bỏ khỏi phần đã chọn
await p.click('[data-act=pickAll]');await p.click('.cal [data-date="2026-12-20"]');assert((await p.innerText('.selbar')).includes('Đã chọn 2 khoản'));await p.click('.cal [data-date="2026-12-20"]');
await p.emulateMedia({colorScheme:'dark'});await p.evaluate(()=>scrollTo(0,650));await shot('so8-dark');await p.setViewportSize({width:320,height:568});await shot('so8-320');await p.setViewportSize({width:390,height:664});await p.click('text=Xong');assert.equal(await p.locator('.selbar').count(),0);await top();await shot('so9-dark');
await p.reload();await p.click('nav button[data-k=book]');assert((await p.innerText('.bal')).includes('35.505.000 đ'));assert.deepEqual(errs,[]);console.log('e2e-so đạt');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
