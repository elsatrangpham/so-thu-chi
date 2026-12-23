const {chromium,devices}=require('playwright'),assert=require('assert'),fs=require('fs');
// Màn Báo cáo. Đồng hồ cố định 22/12/2026. BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e-viec-baocao.cjs
const D=process.env.OUT||'/tmp/so-thu-chi-e2e/',BASE=process.env.BASE||'http://localhost:8152/app/';fs.mkdirSync(D,{recursive:true});
(async()=>{const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined}),p=await c.newPage();p.setDefaultTimeout(4000);
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
await p.clock.setFixedTime(new Date('2026-12-22T10:00:00'));await p.goto(BASE);await p.waitForSelector('text=Thêm nguồn tiền');
const T=()=>p.locator('dialog, main').last(),X=()=>p.locator('dialog').last(),txt=async()=>(await T().innerText()).replace(/\u00a0/g,' '),act=(a,x='')=>T().locator(`[data-act=${a}]${x}`),sel=(k,v)=>T().locator(`select[data-f=${k}]`).selectOption(v);
const has=async(...l)=>{const t=await txt();for(const s of l)assert(t.includes(s),`thiếu "${s}" trong:\n${t}`)},not=async s=>assert(!(await txt()).includes(s),s);
const over=async n=>assert(await p.evaluate(()=>{const d=[...document.querySelectorAll('html, dialog')].at(-1);return d.scrollWidth<=innerWidth}),'tràn '+n);
const shot=async(n,y=0)=>{await p.evaluate(y=>scrollTo(0,y),y);await p.screenshot({path:D+n+'.png'})};
const full=async n=>{const v=p.viewportSize(),h=await p.evaluate(()=>document.documentElement.scrollHeight);await p.setViewportSize({width:v.width,height:h});await p.screenshot({path:D+n+'.png'});await p.setViewportSize(v)};
const seed=(extra=0,none=false)=>p.evaluate(async([extra,none])=>{const db=await import(location.pathname+'js/db.js'),core=await import(location.pathname+'js/core.js');let n=0;const t=(type,amount,date,src,x={})=>({id:'t'+n++,t:n,type,amount,date,src,note:'',...x});
const cats=['Ăn uống','Cà phê','Di chuyển','Hoá đơn','Mua sắm','Sức khoẻ <i>'].map((name,i)=>({id:'o'+i,name,kind:'out'})).concat({id:'i0',name:'Lương',kind:'in'}),tx=[];
if(!none){for(const [m,k] of [['2026-07',1],['2026-08',2],['2026-09',2],['2026-10',3],['2026-11',4],['2026-12',5]]){tx.push(t('in',20000000,m+'-05','vcb',{cat:'i0'}));for(let i=0;i<6;i++)if(!(m==='2026-12'&&i===5))tx.push(t('out',(i+1)*k*200000,`${m}-${String(3+i*3).padStart(2,'0')}`,i%2?'tm':'vcb',{cat:'o'+i}))}
tx.push(t('xfer',3000000,'2026-12-02','vcb',{dst:'tm'}),t('xfer',500000,'2026-12-10','tm',{dst:'vcb'}),t('out',7000000,'2026-12-04','vcb',{cat:'o4',excl:true}),t('in',100000,'2026-12-04','cu',{cat:'i0'}),t('out',45000,'2026-12-20',null,{cat:'o1'}),t('out',90000,'2026-12-28','tm',{cat:'o0'}));}
for(let i=0;i<extra;i++){const d=new Date(2024,0,1+i%1080);tx.push(t(i%9?'out':'in',10000+i,core.today&&`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,i%2?'tm':'vcb',{cat:i%9?'o'+i%6:'i0'}))}
await db.replaceAll({txns:tx,cats,sources:[{id:'tm',name:'Tiền mặt',kind:'cash',order:1},{id:'vcb',name:'Vietcombank',kind:'bank',order:2},{id:'cu',name:'Ví cũ',kind:'ewallet',order:3,hidden:true},{id:'cu2',name:'Ẩn không dùng',kind:'other',order:4,hidden:true}],counts:[{id:'c1',date:'2026-10-31',items:{tm:2000000}},{id:'c2',date:'2026-11-15',items:{vcb:30000000}}],budgets:[],recurring:[],meta:[]});core.refresh()},[extra,none]);
const open=async()=>{await p.evaluate(async()=>{const c=await import(location.pathname+'js/core.js');c.sheets.slice().forEach(s=>s.close());c.ACT.report({now:1})});if(!await p.locator('.how[open]').count())await p.click('[data-act=repHow]')};
// trống
await seed(0,true);await p.click('nav [data-k=report]');await not('Kỳ đang xem');await not('Đã qua 22 trên 31 ngày');await open();await has('Tháng 12/2026','đã qua 22 trên 31 ngày','Kỳ này chưa có khoản chi nào.');await full('bc-trong');for(const u of ['day','week','quarter','year','all','custom'])await sel('unit',u);await p.waitForTimeout(50);
// tháng, mọi nguồn. Chi 12: (1+..+5)*1tr=15tr + 45k + 90k
await seed();await open();await has('20.100.000 đ','15.135.000 đ','4.965.000 đ','01/12/2026 đến 31/12/2026','Số dư đầu kỳ là số cuối ngày 30/11/2026','Số dư hôm nay là số cuối ngày 22/12/2026','chia cho 22 ngày đã qua, kỳ này có 31 ngày','684.000 đ','Thu nhiều hơn chi','So với trung bình 22 ngày đầu của 3 tháng trước','trung bình 22 ngày đầu của 3 tháng trước: chi 12.600.000 đ','Chi nhiều hơn 2.445.000 đ (19%)','Không tính báo cáo','7.000.000 đ','nguồn đang ẩn','chưa rõ nguồn');
await not('Chuyển tiền với nguồn khác');await over('390');await shot('bc-1');await full('bc-thang');
// đầu kỳ: tm 2tr -tháng 11 (o1 800k*2=1.6tr,o3 3.2tr,o5 4.8tr)= -7.6tr; vcb 30tr sau 15/11: o4 ngày 15 đã gồm => 30tr
await has('22.400.000 đ');
await act('repEx').click();await has('7.000.000 đ','Mua sắm');await X().locator('[data-act=close]').click();
await act('catTx').first().click();await has('Mua sắm');await not('7.000.000 đ');await X().locator('[data-act=close]').click();
await has('1 nhóm trước có chi, kỳ này chưa có');await act('repGone').click();await has('Sức khoẻ <i>');
await act('repType','[data-k=in]').click();await has('Lương');await act('repType','[data-k=out]').click();
// chạm cột: cửa sổ sáu tháng đứng yên
await act('repCol').nth(2).click();await has('01/09/2026 đến 30/09/2026');assert.equal(await act('repCol').nth(5).getAttribute('data-d'),'2026-12-01');await act('repCol').nth(5).click();
// nguồn riêng
await sel('src','vcb');await has('20.000.000 đ','Chuyển tiền với nguồn khác','3.000.000 đ','500.000 đ','30.000.000 đ');await full('bc-nguon');await act('repXfer').click();assert.equal(await X().locator('.row').count(),2);await X().locator('[data-act=close]').click();
await sel('src','cu');await has('100.000 đ','Chưa có số dư vì chưa đếm tiền lần nào');await sel('src','?');await has('45.000 đ');await not('Số dư');assert(!(await T().locator('select[data-f=src]').innerText()).includes('Ẩn không dùng'));
await sel('src','tm');await sel('unit','month');await act('repStep','[data-n="-1"]').click();await act('repStep','[data-n="-1"]').click();await has('Tháng 10/2026','Chưa rõ','Số dư chỉ có từ 31/10/2026','2.000.000 đ');
await act('repStep','[data-n="-1"]').click();await act('repStep','[data-n="-1"]').click();await has('Mới có dữ liệu của 1 tháng trước, chưa đủ 3.');await act('repStep','[data-n="-1"]').click();await has('Chưa có tháng trước nào để so sánh.');await sel('src','');
// kỳ khác: đổi đơn vị từ tháng 7 thì giữ quanh tháng 7
await sel('unit','quarter');await has('01/07/2026 đến 30/09/2026','Thu chi 6 quý');await sel('unit','month');for(let i=0;i<5;i++)await act('repStep','[data-n="1"]').click();await has('01/12/2026 đến');
await sel('unit','week');await has('21/12/2026 đến 27/12/2026','đã qua 2 trên 7 ngày');await act('repStep','[data-n="1"]').click();await has('28/12/2026 đến 03/01/2027','chưa tới','Kỳ này chưa tới nên chưa có số dư','90.000 đ');await not('Trung bình mỗi ngày');await full('bc-tuan');
await act('repStep','[data-n="-1"]').click();await sel('unit','day');await has('22/12/2026','Thu chi 6 ngày');await full('bc-ngay');await sel('unit','year');await has('01/01/2026 đến 31/12/2026');await full('bc-nam');
await sel('unit','all');await has('03/07/2026 đến 28/12/2026','Số dư hôm nay','từ khoản đầu tiên đến hôm nay');await not('Số dư đầu kỳ');await act('repCol').nth(2).click();await full('bc-tatca');await act('repOpen').click();assert.notEqual(await T().locator('select[data-f=unit]').inputValue(),'all');
// tự chọn
await sel('unit','month');await sel('unit','custom');const d=k=>T().locator(`[data-f=${k}]`);await d('from').fill('2028-03-01');await d('to').fill('2026-12-10');await act('repRange').click();assert((await p.innerText('#toast')).includes('Ngày bắt đầu'));
await d('from').fill('2026-12-01');await act('repRange').click();await has('01/12/2026 đến 10/12/2026, 10 ngày','Thu chi từng ngày');await full('bc-tuchon');await act('repStep','[data-n="-1"]').click();await has('21/11/2026 đến 30/11/2026');assert.equal(await d('from').inputValue(),'2026-11-21');
await d('from').fill('2028-02-28');await d('to').fill('2028-03-01');await act('repRange').click();await has('28/02/2028 đến 01/03/2028','chưa tới');
// nhiều dữ liệu
await seed(10000);await open();for(const u of ['month','week','day','all']){const ms=await p.evaluate(async u=>{const c=await import(location.pathname+'js/core.js'),q=document.querySelector('main [data-f=unit]');q.value=u;const t=performance.now();q.dispatchEvent(new Event('change',{bubbles:true}));return performance.now()-t},u);console.log('vẽ',u,Math.round(ms),'ms');assert(ms<500)}
// 320 và tối
await seed();await open();await p.setViewportSize({width:320,height:568});for(const u of ['week','day','quarter','year','all','custom','month']){await sel('unit',u);await over('320 '+u);const cut=await p.evaluate(()=>[...document.querySelectorAll('main .chart small,main .io b,main .rep-pick b,main .bal .n')].filter(x=>x.scrollWidth>x.parentElement.clientWidth+1).map(x=>`${x.innerText} ${x.scrollWidth}>${x.parentElement.clientWidth}`));assert.deepEqual(cut,[],u+cut);if(u==='week'||u==='custom')await shot('bc-320-'+u)}await full('bc-320');
await p.emulateMedia({colorScheme:'dark'});await p.setViewportSize({width:390,height:664});await full('bc-toi');
assert.deepEqual(errs,[]);console.log('báo cáo: đạt');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
