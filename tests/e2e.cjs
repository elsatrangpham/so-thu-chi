const {chromium,devices}=require('playwright'),assert=require('assert'),fs=require('fs');
// BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e.cjs
const D=(process.env.OUT||'/tmp/so-thu-chi-e2e/'),BASE=process.env.BASE||'http://localhost:8123/app/';fs.mkdirSync(D,{recursive:true});
const iso=(n=0)=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`},vn=s=>s.split('-').reverse().join('/');
(async()=>{const b=await chromium.launch();const c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,acceptDownloads:true,reducedMotion:'reduce'});const p=await c.newPage();p.setDefaultTimeout(4000);
const errs=[],ext=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));c.on('request',r=>{if(!r.url().startsWith(new URL(BASE).origin)&&!/^(data|blob):/.test(r.url()))ext.push(r.url())});
let ans='';p.on('dialog',d=>d.type()==='prompt'?d.accept(ans):d.accept());
await p.goto(BASE);const T=()=>p.locator('dialog').last();const cat=async n=>{if(await T().locator('.kpad.up').count())await T().locator('.kpad .done').click();await T().locator('[data-act=catAll]').click();await T().locator(`[data-act=pick]:text-is("${n}")`).click()};const tapSave=async()=>{await p.waitForTimeout(60);const k=T().locator('.kpad.up .done');if(await k.count()){await k.click();await p.waitForFunction(()=>!document.querySelector('.kpad.up'))}await T().locator('[data-act=save]').click()};const save=()=>tapSave();
const shot=n=>p.screenshot({path:D+n+'.png'});const toast=()=>p.locator('#toast').innerText();
await p.waitForSelector('text=Thêm nguồn tiền');await shot('1');
async function src(n,v,d){await p.evaluate(()=>import(new URL('js/core.js',document.baseURI)).then(m=>m.ACT.source({})));await T().locator('[data-f=name]').fill(n);await T().locator('[data-f=amount]').pressSequentially(v);await T().locator('[data-k=when][data-v=other]').click();await T().locator('[data-f=date]').fill(d);await save();await p.waitForFunction(()=>!document.querySelector('dialog'))}
await src('Tiền mặt','2000000',iso(-10));await src('Vietcombank','15000000',iso(-10));
assert((await p.innerText('.hero')).includes('17.000.000 đ'));
async function add(type,amt,o={}){await p.click('.add');if(type!=='out')await T().locator(`.seg >> text=${type}`).first().click();await T().locator('[data-f=amount]').fill(String(amt));if(o.cat)await cat(o.cat);for(const k of ['src','dst'])if(o[k])await T().locator(`select[data-f=${k}]`).selectOption({label:o[k]});for(const k of ['person','date','note'])if(o[k])await T().locator(`[data-f=${k}]`).fill(o[k]);if(o.shot)await shot(o.shot);await save();await p.waitForFunction(()=>!document.querySelector('dialog'));await p.waitForTimeout(30)}
await add('out',50000,{src:'Tiền mặt',cat:'Ăn uống',date:iso(-5),note:'<b>phở</b>',shot:'2'});
await add('Thu',10000000,{src:'Vietcombank',cat:'Lương',date:iso(-4)});
await add('Chuyển',1000000,{src:'Vietcombank',dst:'Tiền mặt',date:iso(-3)});
await add('Vay nợ',300000,{src:'Tiền mặt',person:'An',date:iso(-3)});
assert((await p.innerText('.hero')).includes('26.650.000 đ'),await p.innerText('.hero'));
// nhóm mới
ans='Thú cưng';await p.click('.add');await T().locator('[data-act=catAll]').click();await T().locator('[data-act=fresh]').click();await p.waitForTimeout(150);assert.equal(await T().locator('[data-act=catAll]').innerText(),'Thú cưng');await T().locator('[data-act=close]').click();await p.click('.ask [data-ask=yes]');
// đếm
await p.click('nav >> text=Khác');await p.click('main [data-act=counts]');await T().locator('.btn[data-act=count]').first().click();
await T().locator('input[data-money]').nth(0).pressSequentially('2600000');await T().locator('input[data-money]').nth(1).pressSequentially('24000000');
assert((await T().innerText()).includes('thiếu 50.000 đ'));await shot('3');await save();await p.waitForTimeout(100);await shot('4');
assert((await T().innerText()).includes('Thiếu 50.000 đ'));assert((await T().innerText()).includes('Khớp'));
await T().locator('[data-act=recon] >> text=Thiếu').click();await shot('5');
await T().locator('text=Để đó').click();await T().locator('text=Mở lại').click();
await T().locator('[data-act=adjust]').click();await p.waitForTimeout(150);assert((await T().innerText()).includes('Khớp'));
await p.click('#toast button');await p.waitForTimeout(150);assert((await T().innerText()).includes('Thiếu'));
await T().locator('[data-act=missing]').click();await cat('Cà phê');await save();await p.waitForTimeout(150);assert((await toast()).includes('Số dư Tiền mặt giữ nguyên'));assert((await T().innerText()).includes('Khớp'));await T().locator('[data-act=close]').click();await T().locator('[data-act=close]').click();
// CSV
const mk=(i)=>{const d=new Date();d.setMonth(d.getMonth()-(i%7));d.setDate(1+(i*7)%27);return vn(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`)};
let csv='\uFEFFSTT;Ghi chú;Số tiền;Nhóm;Ví;Đơn vị tiền tệ;Ngày;Sự kiện;Không tính vào báo cáo\n';const G=['Ăn uống','Di chuyển','Hoá đơn & Tiện ích','Mua sắm','Lương'];
for(let i=0;i<3000;i++)csv+=`${i+1};"ghi, chú ${i}";${i%5==4?'':'-'}${(i%90+10)}.000;${G[i%5]};Ví;₫;${mk(i)};;\n`;csv+='x;USD;5;Khác;Ví;USD;01/01/2026;;\n';fs.writeFileSync(D+'ml.csv',csv);
await p.click('nav >> text=Khác');
async function pick(sel,f){const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.locator(sel).last().click()]);await fc.setFiles(f)}
await pick('main [data-act=import]',D+'ml.csv');await T().waitFor();await shot('6');await T().locator('[data-act=next]').click();await shot('7');await T().locator('[data-act=next]').click();await shot('8');
let x=await T().innerText();assert(/Sẽ nhập\s+3000/.test(x),x);assert(/Không nhập được\s+1/.test(x));
const still=p.getByRole('button',{name:'Vẫn nhập hết'});if(await still.count())await still.click(); // tuỳ ngày chạy có thể có khoản nghi trùng
let t0=Date.now();await T().locator('[data-act=go]').click();await p.waitForSelector('text=Đã nhập 3000');console.log('nhập ms',Date.now()-t0);await shot('9');
await p.click('nav >> text=Khác');await pick('main [data-act=import]',D+'ml.csv');await T().locator('[data-act=next]').click();await T().locator('[data-act=next]').click();assert(/bỏ qua\s+3000/.test(await T().innerText()));await T().locator('[data-act=close]').click();await p.click('.ask [data-ask=yes]');
// báo cáo
await p.click('nav >> text=Báo cáo');await shot('10');await p.locator('main [data-act=catTx]').first().click();await p.waitForTimeout(50);await T().locator('[data-act=close]').click();await p.click('nav >> text=Khác');
// ngân sách, vay nợ, định kỳ, ngày đếm
await p.click('main [data-act=budgets]');await T().locator('.btn[data-act=budget]').click();await T().locator('select[data-f=cat]').selectOption('*');await T().locator('[data-money]').fill('90000000');await save();await p.waitForTimeout(100);await T().locator('[data-act=close]').click();
await p.click('main [data-act=debts]');await T().locator('[data-act=settle]').click();assert.equal(await T().locator('[data-f=amount]').inputValue(),'300.000');assert.equal(await T().locator('select[data-f=src]').inputValue(),'');await T().locator('select[data-f=src]').selectOption({label:'Tiền mặt'});await T().locator('[data-cnt] [data-v=yes]').click();await save();await p.waitForTimeout(150);assert(!(await T().innerText()).includes('An\n'));await T().locator('[data-act=close]').click();
await p.click('main [data-act=recurring]');await T().locator('[data-act=rule]').click();await T().locator('[data-f=amount]').fill('3000000');await T().locator('select[data-f=src]').selectOption({label:'Vietcombank'});await cat('Gia đình');await save();await p.waitForTimeout(100);await shot('11');await T().locator('[data-act=post]').click();await T().locator('[data-cnt] [data-v=yes]').click();await save();await p.waitForTimeout(100);assert(!(await T().locator('[data-act=post]').count()));await T().locator('[data-act=close]').click();
await p.click('main [data-act=settings]');await T().locator('select').selectOption('31');await save();
// sao lưu rồi khôi phục
const [dl]=await Promise.all([p.waitForEvent('download').catch(()=>null),p.click('main [data-act=backup]')]);await dl.saveAs(D+'bk.json');const bk=JSON.parse(fs.readFileSync(D+'bk.json'));
await p.click('nav >> text=Tổng quan');const hero=await p.innerText('.hero');await shot('12');await p.screenshot({path:D+'12f.png',fullPage:true});
await p.click('nav >> text=Khác');await p.click('main [data-act=imports]');await T().locator('[data-act=undoImport]').click();await p.waitForTimeout(300);await T().locator('[data-act=close]').click();
await pick('main [data-act=restore]',D+'bk.json');await T().locator('[data-act=swap]').click();await p.waitForSelector('text=Đã khôi phục');
// offline
await p.evaluate(()=>navigator.serviceWorker.ready);await p.waitForTimeout(300);await p.reload();await c.setOffline(true);await p.reload();await p.waitForSelector('.hero');assert.equal(await p.innerText('.hero'),hero);
const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert(over<=0,'tràn '+over);await c.setOffline(false);
// tìm
await p.click('nav button[data-k=book]');await p.locator('#find').pressSequentially('pho');assert((await p.innerText('#book')).includes('<b>phở</b>'));
await p.locator('#find').fill('');await p.click('[aria-label="Hiện lịch"]');await p.waitForSelector('.cal');await shot('cal1');await p.locator(`.cal [data-date="${iso(-5)}"]`).click();assert.equal(await p.locator('dialog').count(),0);assert((await p.innerText('#book')).includes('<b>phở</b>'));assert.equal(await p.locator('#book .day').count(),1);assert(/[−+]/.test(await p.innerText('#book .day .n')));await p.screenshot({path:D+'cal2.png',fullPage:false});
await p.click('.add');assert.equal(await T().locator('[data-f=date]').inputValue(),iso(-5));await T().locator('[data-act=close]').click();
await p.click('[aria-label="Ẩn lịch"]');await p.waitForSelector('[aria-label="Hiện lịch"]');assert.equal(await p.locator('.cal').count(),0);await p.evaluate(()=>scrollTo(0,0));await shot('cal4');await p.reload();await p.click('nav button[data-k=book]');await p.click('[aria-label="Hiện lịch"]');await p.waitForSelector('.cal');
await p.locator(`.cal [data-date="${iso(-5)}"]`).click();await p.click('text=Xem cả tháng');assert(await p.locator('#book .day').count()>1);await p.locator(`.cal [data-date="${iso(-5)}"]`).click();await p.locator('[data-act=calToggle]').scrollIntoViewIfNeeded();await p.evaluate(()=>scrollTo(0,330));await shot('cal5');
const clip=()=>p.evaluate(()=>[...document.querySelectorAll('.cal small')].filter(x=>x.scrollWidth>x.parentElement.clientWidth).map(x=>x.innerText));assert.deepEqual(await clip(),[]);await p.setViewportSize({width:320,height:568});assert.deepEqual(await clip(),[]);await p.setViewportSize({width:390,height:664});
await p.emulateMedia({colorScheme:'dark'});await shot('cal3');await p.emulateMedia({colorScheme:'dark'});await p.click('nav button[data-k=report]');await shot('13');
await p.setViewportSize({width:320,height:568});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
console.log('txns',bk.txns.length,'lỗi',errs,'ra ngoài',ext);await b.close()})().catch(e=>{console.error(e);process.exit(1)})
