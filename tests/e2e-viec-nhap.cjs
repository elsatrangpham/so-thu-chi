const {chromium,devices}=require('playwright'),assert=require('assert'),fs=require('fs');
// BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e-viec-nhap.cjs
const D=process.env.OUT||'/tmp/so-thu-chi-nhap/',BASE=process.env.BASE||'http://localhost:8151/app/';fs.mkdirSync(D,{recursive:true});
const iso=(n=0)=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const H='Id,Date,Category,Amount,Currency,Wallet,Note,With,Event,Exclude from report,Members\n',file=(n,b)=>{fs.writeFileSync(D+n,b);return D+n};
(async()=>{const b=await chromium.launch(),errs=[],ext=[];
const fresh=async()=>{const c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,acceptDownloads:true,reducedMotion:'reduce'}),p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));c.on('request',r=>{if(!r.url().startsWith(new URL(BASE).origin)&&!/^(data|blob):/.test(r.url()))ext.push(r.url())});p.on('dialog',d=>d.accept());await p.goto(BASE);await p.waitForSelector('text=Thêm nguồn tiền');return p};
const db=(p,k)=>p.evaluate(async k=>{const m=await import('./js/db.js');return m.all(k)},k);
const put=(p,ops)=>p.evaluate(async ops=>{const m=await import('./js/db.js'),c=await import('./js/core.js');await m.commit(ops);c.refresh()},ops);
let p=await fresh();const T=()=>p.locator('dialog').last(),A=n=>T().locator(`[data-act=${n}]`).first(),txt=()=>T().innerText(),shot=n=>p.screenshot({path:D+n+'.png'});
const pick=async f=>{await p.evaluate(()=>document.querySelector('nav button[data-k=more]').click());const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.locator('main [data-act=import]').click()]);await fc.setFiles(f);await T().waitFor()};
const noOver=async()=>{const o=await p.evaluate(()=>{const d=document.querySelector('dialog:last-of-type');return (d||document.documentElement).scrollWidth-innerWidth});assert(o<=0,'tràn '+o)};
const looks=async n=>{await p.setViewportSize({width:320,height:568});await noOver();await shot(n+'-320');await p.setViewportSize({width:390,height:664});await p.emulateMedia({colorScheme:'dark'});await shot(n+'-toi');await p.emulateMedia({colorScheme:'light'});await shot(n)};
const at=async t=>T().locator(`h2:has-text("${t}")`).first().evaluate(e=>e.scrollIntoView());
await put(p,[['sources','put',{id:'a',name:'Tiền mặt',kind:'cash',hidden:false,order:1}],['sources','put',{id:'b',name:'Bank',kind:'bank',hidden:false,order:2}],['txns','put',{id:'o1',t:1,type:'out',amount:50000,date:'2026-12-15',src:'a',cat:'out-0',note:'phở',excl:false}]]);
// L7: ngày không chắc thì phải chọn
await pick(file('ngan.csv',H+'1,12/03/2026,Food,-50000,VND,A,,,,,\n2,12/05/2026,Food,-60000,VND,A,,,,,\n'));
assert(await A('next').isDisabled());assert((await txt()).includes('Chọn kiểu ngày'));await at('Chọn kiểu ngày');await looks('L7');
await T().locator('.choice[data-v=mdy]').click();assert(await A('next').isEnabled());await A('next').click();await A('next').click();assert((await txt()).includes('03/12/2026 đến 05/12/2026'));await A('close').click();await p.click('.ask [data-ask=yes]');
// File đủ loại
const csv=H+`1,12/15/2026,Food,-50000,VND,Tiền mặt,Phở sáng,Lan,Đà Lạt 2026,,Hoa
2,12/03/2026,Salary,15000000,VND,Bank,Lương,,,,
3,12/01/2026,Other Income,785852,VND,Bank,Điều chỉnh số dư,,,,
4,11/20/2026,Loan,-2000000,VND,Bank,Minh mượn,,,,
5,11/21/2026,Loan,-300000,VND,Bank,minh mượn,,,,
6,11/22/2026,Loan,-100000,VND,Bank,,,,,
7,12/05/2026,Outgoing Transfer,-1000000,VND,Bank,,,,,
8,12/05/2026,Incoming Transfer,1000000,VND,Tiền mặt,,,,,
9,12/06/2026,Outgoing Transfer,-70000,VND,Bank,,,,,
10,12/07/2026,Shopping,-450000,VND,Bank,giày New Balance,,,,
11,12/08/2026,Food,-9000,VND,Bank,"chưa đóng,,,,
12,12/09/2026,Food,-8000,VND,Bank,ok,,,,
`;
await pick(file('du.csv',csv));let x=await txt();assert(x.includes('Event')&&x.includes('Members')&&x.includes('Cột khác trong file'));
await at('Cột khác');await T().locator('[data-f="x:10"]').uncheck();assert((await txt()).includes('Sẽ không nhập cột: Members'));await looks('L3');
await A('next').click();assert((await txt()).includes('đã được chọn sẵn'));await A('next').click();const op=async t=>{const s=T().locator(`details:not([open])>summary:has-text("${t}")`);if(await s.count())await s.first().click()};await op('Không tính vào báo cáo');x=await txt();
assert(/Tổng thu\s+tiền vào\s+15\.000\.000/.test(x),x);assert(/Tổng chi\s+tiền ra\s+517\.000/.test(x),x);assert(/Chuyển giữa nguồn\s*1 khoản\s+1\.000\.000/.test(x),x);assert(x.includes('Tổng trong báo cáo'));assert(x.includes('1 dòng chuyển tiền không có dòng khớp ở ví kia'));
assert(await T().locator('button:has-text("Nhập"):disabled').count());await looks('L1');
assert(x.includes('Nghi trùng: 1 khoản'));await at('Nghi trùng');await looks('L9');await T().locator('[data-act=dupAll][data-v="1"]').click();assert(/Nghi trùng, bạn chọn bỏ qua\s+1/.test(await txt()));assert(/Tổng chi\s+tiền ra\s+467\.000/.test(await txt()));
await T().locator('[data-f="s:0"]').uncheck();assert(/Tổng chi\s+tiền ra\s+517\.000/.test(await txt()));
await at('Giống điều chỉnh');assert.equal(await T().locator('[data-f="a:0"]').isChecked(),true);assert.equal(await T().locator('[data-f="a:1"]').isChecked(),false);await looks('L2');
await T().locator('[data-f="a:0"]').uncheck();assert(/Tổng thu\s+tiền vào\s+15\.785\.852/.test(await txt()));await T().locator('[data-f="a:0"]').check();
await at('Tên người');assert.equal(await T().locator('[data-f="n:0"]').inputValue(),'Minh');assert((await txt()).includes('1 khoản vay nợ chưa có tên'));await T().locator('[data-f="n:1"]').pressSequentially('Tú');assert(await T().locator('[data-f="n:1"]').evaluate(e=>e===document.activeElement));await T().locator('[data-f="n:1"]').blur();assert(!(await txt()).includes('khoản vay nợ chưa có tên'));await looks('L4');
const nm=()=>T().locator('input[data-f^="n:"]').evaluateAll(l=>l.map(x=>x.value).join()),n0=await nm();await T().locator('[data-f=bulk]').fill('Hà');await T().locator('[data-act=nameAll][data-v="1"]').click();assert((await nm()).split(',').every(x=>x==='Hà'));assert((await txt()).includes('Vay nợ còn lại theo file'));await T().locator('[data-act=nameReset]').click();assert((await nm()).startsWith('Minh,,')||(await nm())==='Minh,');await T().locator('[data-f=bulk]').fill('Tú');await T().locator('[data-act=nameAll][data-v=""]').click();assert.equal(await nm(),n0);
await A('split').click();assert.equal(await T().locator('[data-f^="n:"]').count(),3);
await at('Chuyển tiền giữa');await looks('L8');
await T().locator('summary:has-text("dòng app chưa đọc chắc")').click();assert((await txt()).includes('Dòng 12 trong file: Dấu ngoặc kép mở mà không đóng'));
const say=await T().locator('[data-act=go]').innerText();assert.equal(say,'Nhập 11 khoản');await A('go').click();await p.waitForSelector('text=Đã nhập 11 khoản');
let l=(await db(p,'txns')).filter(t=>t.imp);assert.equal(l.length,11);const by=a=>l.find(t=>t.amount===a);
assert.equal(by(50000).person,'Lan');assert.equal(by(50000).note,'Phở sáng · Event: Đà Lạt 2026');assert.deepEqual([by(1000000).type,by(1000000).src,by(1000000).dst],['xfer','b','a']);assert.equal(by(785852).excl,true);assert.equal(by(2000000).person,'Minh');assert.equal(by(300000).person,'Minh');assert.equal(by(100000).person,'Tú');assert.equal(by(8000).note,'ok');
// tổng xem trước bằng báo cáo thật
const tot=await p.evaluate(async()=>{const m=await import('./js/db.js'),L=await import('./js/logic.js');const r=L.monthTotals(m.all('txns').filter(t=>t.imp),L.periodOf('2026-12-01','all'));return [r.in,r.out]});assert.deepEqual(tot,[15000000,517000]);
await pick(D+'du.csv');await A('next').click();await A('next').click();assert(/bỏ qua\s+12/.test(await txt()),await txt());await A('close').click();await p.click('.ask [data-ask=yes]');
// UTF-16 không BOM
await pick(file('utf16.csv',Buffer.from('Id\tDate\tCategory\tAmount\tCurrency\tNote\tWallet\r\n1\t16/12/2026\tĂn uống\t-51000\tVND\t\tBank\r\n','utf16le')));assert(await A('next').isEnabled());await A('close').click();
// T7, L13 xuất
const [ew]=[await p.evaluate(()=>document.querySelector('main [data-act=csv]').click())];await T().waitFor();assert((await txt()).includes('Sẽ xuất 12 dòng'));
await T().locator('select[data-f=unit]').selectOption('month');assert(/Tháng \d+\/\d{4}/.test(await txt()));await looks('T7');await T().locator('[data-n="-1"]').click();await T().locator('select[data-f=cat]').selectOption('debt');
await T().locator('select[data-f=unit]').selectOption('custom');await T().locator('[data-f=from]').fill('2026-11-01');await T().locator('[data-f=to]').fill('2026-11-21');assert((await txt()).includes('Sẽ xuất 2 dòng'));await T().locator('[data-f=to]').fill('2026-10-21');assert((await txt()).includes('Ngày đầu phải trước'));assert(await A('doExport').isDisabled());
await T().locator('select[data-f=unit]').selectOption('all');await T().locator('select[data-f=cat]').selectOption('');await T().locator('select[data-f=src]').selectOption('a');assert((await txt()).includes('Sẽ xuất 3 dòng'));await T().locator('select[data-f=src]').selectOption('');
const [dl]=await Promise.all([p.waitForEvent('download'),A('doExport').click()]);await dl.saveAs(D+'xuat.csv');assert(fs.readFileSync(D+'xuat.csv','utf8').includes('"Có"'));
await pick(D+'xuat.csv');assert(await A('next').isEnabled());await A('next').click();await A('next').click();assert((await txt()).includes('Nghi trùng: 6 khoản'));await A('close').click();await p.click('.ask [data-ask=yes]');
const all0=await db(p,'txns');
p=await fresh();await put(p,[['sources','put',{id:'a',name:'Tiền mặt',kind:'cash',hidden:false,order:1}],['sources','put',{id:'b',name:'Bank',kind:'bank',hidden:false,order:2}]]);await pick(D+'xuat.csv');await A('next').click();await A('next').click();await A('go').click();await p.waitForSelector('text=Đã nhập 12 khoản');
const sig=l=>l.map(t=>[t.type,t.amount,t.date,t.src||'',t.dst||'',t.note||'',t.person||'',!!t.excl].join('|')).sort();assert.deepEqual(sig(await db(p,'txns')),sig(all0));
// bản sao lưu: trường mới hợp lệ thì nhận, sai kiểu thì từ chối, bản cũ không có vẫn nhận
const vb=await p.evaluate(async()=>{const {validBackup:v}=await import('./js/backup.js');const mk=(t={},s={},r={},c={})=>({app:'so-thu-chi',version:1,txns:[{id:'1',type:'out',amount:1,date:'2026-01-01',...t}],sources:[{id:'s',name:'S',...s}],cats:[{id:'c',name:'C',...c}],counts:[],budgets:[],meta:[],recurring:[{id:'r',start:'2026-01-01',unit:'month',every:1,done:0,amount:1,...r}]});
return [[mk(),mk({loan:'x',person:'An',key2:'k',ext:'e'},{noTotal:true,icon:'i',goal:{},deposit:{}},{until:'2027-01-01',times:3},{icon:'i'}),mk({person:undefined},{goal:null},{until:null,times:null})].map(v),[mk({loan:1}),mk({person:{}}),mk({},{noTotal:'x'}),mk({},{icon:1}),mk({},{goal:[]}),mk({},{deposit:'x'}),mk({},{},{until:'x'}),mk({},{},{times:0}),mk({},{},{},{icon:{}})].map(v)]});assert(vb[0].every(x=>x===true),JSON.stringify(vb));assert(vb[1].every(x=>x===false),JSON.stringify(vb));
// L12 nhắc đếm
const due=iso(-3),day=+due.slice(8);if(day<=28){await put(p,[['meta','put',{id:'countDay',value:day}],['meta','put',{id:'countSince',value:iso(-60)}],['counts','put',{id:'c1',date:iso(-20),items:{a:1000,b:2000}}],['sources','put',{id:'m',name:'Momo',kind:'ewallet',hidden:false,order:3}],['counts','put',{id:'c2',date:iso(-1),items:{m:5,b:7}}]]);
await p.click('nav button[data-k=home]');x=await p.innerText('main');assert(x.includes('Đếm tiền'),x);await looks('L12');await p.click('nav button[data-k=more]');await p.click('main [data-act=counts]');assert((await T().innerText()).includes('Còn phải đếm: Tiền mặt'));
await T().locator('.btn[data-act=count]').first().click();await T().locator('[data-f="v:a"]').fill('900');await T().locator('.kpad .done').click();await A('save').click();await p.waitForTimeout(150);await A('close').click();await p.click('nav button[data-k=home]');assert(!(await p.innerText('main')).includes('Đếm tiền'))}else console.log('bỏ qua L12 vì ngày',day);
// 10.000 dòng, nhiều nghi trùng, nhiều tên, nhiều cặp chuyển
p=await fresh();await put(p,[['sources','put',{id:'a',name:'A',kind:'cash',hidden:false,order:1}],['sources','put',{id:'b',name:'B',kind:'bank',hidden:false,order:2}]]);
let s=H;for(let i=0;i<10000;i++){const d=new Date(2018,0,1+(i>>3)),q=`${d.getMonth()+1}/${d.getDate()}/${d.getFullYear()}`,k=i%8,n=1000*(i%977+1);s+=k===6?`${i},${q},Outgoing Transfer,-${n},VND,A,,,,,\n`:k===7?`${i},${q},Incoming Transfer,${1000*((i-1)%977+1)},VND,B,,,,,\n`:k===5?`${i},${q},Loan,-${n},VND,A,Người ${i%300} mượn,,,,\n`:k===4&&i%80===4?`${i},${q},Other,${n},VND,A,Điều chỉnh số dư,,,,\n`:`${i},${q},Nhóm ${i%12},-${n},VND,A,"ghi chú, ${i}",,Sự kiện ${i%5},,\n`}
let t0=Date.now();await pick(file('10k.csv',s));await T().locator('text=10000 dòng').waitFor();const t1=Date.now()-t0;await A('next').click();t0=Date.now();await A('next').click();await T().locator('text=Tổng trong báo cáo').waitFor();const t2=Date.now()-t0;x=await txt();assert(x.includes('1250 cặp dòng'),x.slice(0,2000));
t0=Date.now();await op('Xem từng khoản');t0=Date.now();await T().locator('[data-f="a:0"]').uncheck();const t3=Date.now()-t0;t0=Date.now();await A('go').click();await p.waitForSelector('text=Đã nhập 8750 khoản',{timeout:30000});const t4=Date.now()-t0;
await pick(D+'10k.csv');await A('next').click();await A('next').click();assert(/bỏ qua\s+10000/.test(await txt()));await A('close').click();await p.click('.ask [data-ask=yes]');
await pick(file('10k2.csv',s.replaceAll('ghi chú','sửa')));await A('next').click();t0=Date.now();await A('next').click();x=await txt();const t5=Date.now()-t0;assert(/Nghi trùng: 6\d+ khoản/.test(x),x.slice(0,900));await op('Xem từng khoản');await A('showMore').click();assert(await T().locator('[data-f="s:100"]').isVisible(),'mở rồi vẽ lại vẫn mở');await T().locator('[data-act=dupAll][data-v="1"]').click();assert(await T().locator('button:has-text("Nhập 0 khoản")').isDisabled());
// ---- file kiểu Money Lover: UTF-16 LE, tab, 7 cột, 3.300 dòng, 88 kiểu ghi chú vay nợ, app chưa có nguồn nào
const W3=['Tiền mặt','Vietcombank','Momo'],GG=['Ăn uống','Cà phê','Di chuyển','Mua sắm','Tiền nhà','Giải trí','Sức khoẻ','Giáo dục','Quần áo','Du lịch','Nợ quán quen','Đồ dùng'],ml=[['Id','Ngày','Nhóm','Số tiền','Đơn vị tiền tệ','Ghi chú','Ví']];
for(let i=0;i<3300;i++){const d=new Date(2022,0,1+(i>>1)),q=`${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`,k=i%30,v=1000*(i%389+11),j=Math.floor(i/30)%88,D4=[['Thu nợ',1,`Bạn ${j} trả nợ`],['Trả nợ',-1,`Trả cho Bạn ${j}`],['Cho vay',-1,`tạm ứng lần ${j}`],['Đi vay',1,`xoay vòng ${j}`]][j%4];
ml.push([i+1,q,...(k===7?[D4[0],D4[1]*v,'VND',D4[2],W3[0]]:k===10?['Tiền chuyển đi',-5e5-i*1000,'VND','',W3[1]]:k===11?['Tiền chuyển đến',5e5+(i-1)*1000,'VND','',W3[2]]:k===2?['Lương',v*40,'VND','',W3[1]]:[GG[i%12],-v,'VND',`ghi chú ${i%60}`,W3[i%3]])])}
const ML=file('ml-bia.csv',Buffer.concat([Buffer.from([255,254]),Buffer.from(ml.map(r=>r.join('\t')).join('\r\n'),'utf16le')])),see=s=>T().locator(s).first().evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),snap=async()=>JSON.stringify([await db(p,'txns'),await db(p,'sources'),await db(p,'counts')]);
p=await fresh();await pick(ML);x=await txt();assert(x.includes('App đã nhận ra các cột')&&x.includes('Ăn uống')&&x.includes('01/01/2022 là ngày 1 tháng 1'),x);assert.equal(await T().locator('select').count(),0);assert(await see('[data-act=next]'));await looks('gon-1');
await A('editCols').click();assert.equal(await T().locator('[data-f="c:note"]').inputValue(),'5');await T().locator('[data-f="c:note"]').selectOption('-1');await A('next').click();await A('back').click();assert.equal(await T().locator('[data-f="c:note"]').inputValue(),'-1');await T().locator('[data-f="c:note"]').selectOption('5');
await A('next').click();x=await txt();assert(x.includes('Tạo nguồn mới cho 3 ví')&&x.includes('Để "Chưa rõ nguồn"'));for(const g of ['Cho vay (','Nợ quán quen (','Tiền chuyển đi ('])assert(x.includes(g),g);assert(!x.includes('Cà phê ('));await looks('gon-2');await op('nhóm còn lại');assert((await txt()).includes('Cà phê ('));
// lần đầu để Chưa rõ nguồn, giống người bị kẹt ở B2
await A('next').click();assert(await see('[data-act=go]'),'nút Nhập thấy ngay');x=await txt();assert(/\d+ khoản vay nợ chưa có tên/.test(x));assert(x.includes('110 cặp chưa ghép được'));await looks('gon-3');
await T().locator('[data-act=jump][data-k=names]').click();assert(await see('[data-f=bulk]'));await T().locator('[data-f=bulk]').fill('Hà');await T().locator('[data-act=nameAll][data-v="1"]').click();assert((await T().locator('#impDebt').innerText()).includes('Hà'));await op('Sửa tên theo từng ghi chú (88)');assert.equal(await T().locator('[data-f="n:0"]').inputValue(),'Hà');await looks('gon-3-ten');
await A('go').click();await p.waitForSelector('text=Đã nhập 3300 khoản');l=await db(p,'txns');assert(l.every(t=>!t.src));assert.equal((await db(p,'sources')).length,0);assert(l.filter(t=>['lend','borrow','collect','repay'].includes(t.type)).every(t=>t.person==='Hà'));
// một khoản cũ tự gán nguồn, một khoản ghi tay chưa rõ nguồn: không được đụng
const own=l.find(t=>t.amount===13000*1&&t.type==='out')||l.find(t=>t.type==='out'),wl=ml.slice(1).reduce((m,r)=>(m[r[6]]=(m[r[6]]||0)+1,m),{});await put(p,[['sources','put',{id:'rieng',name:'Két',kind:'other',hidden:false,order:0}],['txns','put',{...own,src:'rieng'}],['txns','put',{id:'tay',t:9,type:'out',amount:777,date:'2022-01-01',src:null,cat:own.cat,note:'ghi tay',excl:false}]]);const kept0=await snap();
await pick(ML);await A('next').click();await A('newSrcAll').click();assert((await txt()).includes('cho tới khi bạn đếm tiền lần đầu'));assert.deepEqual(await T().locator('[data-f^="K:"]').evaluateAll(l=>l.map(x=>x.value)),['cash','bank','ewallet']);await looks('tao-nguon');
await T().locator('[data-f="N:0"]').fill('');await A('next').click();assert((await txt()).includes('Nhập tên cho nguồn mới'));await T().locator('[data-f="N:0"]').fill('két');await A('next').click();assert((await txt()).includes('Đã có nguồn tên két'));await T().locator('[data-f="N:0"]').fill('Ví da');await A('next').click();
x=await txt();assert(x.includes('3299 khoản đã nhập đang chưa rõ nguồn'),x);assert(/Ví da\s+\d+ khoản/.test(x));assert(await see('[data-act=fillSrc]'));assert(await A('go').isDisabled());assert.equal(await snap(),kept0,'chưa bấm thì chưa đổi gì');await looks('gan-nguon');
await A('fillSrc').click();await p.waitForSelector('text=Đã gán nguồn cho 3299 khoản');let S3=await db(p,'sources');l=await db(p,'txns');assert.deepEqual(S3.map(s=>s.name).sort(),['Két','Momo','Ví da','Vietcombank'].sort());assert.equal(l.length,3301);assert.equal(l.find(t=>t.id==='tay').src,null);assert.equal(l.find(t=>t.id===own.id).src,'rieng');
const cnt=Object.fromEntries(S3.map(s=>[s.name,l.filter(t=>t.src===s.id).length])),ow=JSON.parse(own.key.replace(/#\d+$/,''))[4];assert.deepEqual(cnt,{'Két':1,'Ví da':wl['Tiền mặt']-(ow==='Tiền mặt'),'Vietcombank':wl.Vietcombank-(ow==='Vietcombank'),Momo:wl.Momo-(ow==='Momo')});
const o0=new Map(JSON.parse(kept0)[0].map(t=>[t.id,t]));for(const t of l){const {src,...a}=t,{src:s0,...b0}=o0.get(t.id);assert.deepEqual(a,b0)}
assert.equal(await A('fillSrc').count(),0);await p.click('#toast button');await A('fillSrc').waitFor();assert.deepEqual(new Set(JSON.parse(await snap())[0].map(t=>JSON.stringify(t))),new Set(JSON.parse(kept0)[0].map(t=>JSON.stringify(t))));assert.equal((await db(p,'sources')).length,1);
await A('fillSrc').click();await p.waitForSelector('text=Đã gán nguồn');await A('close').click();await p.click('.ask [data-ask=yes]');await pick(ML);await A('next').click();await T().locator('[data-f="w:0"]').selectOption({label:'Ví da'});await A('next').click();assert.equal(await A('fillSrc').count(),0,'gán rồi thì không đề nghị nữa');await A('close').click();await p.click('.ask [data-ask=yes]');
await p.click('nav button[data-k=home]');assert((await p.innerText('main')).includes('Chưa rõ'));
// app trống, tạo nguồn ngay khi nhập: hai ví cùng tên mới thì chung một nguồn; hoàn tác lần nhập thì nguồn đi theo
p=await fresh();await pick(ML);await A('next').click();await T().locator('[data-f="w:0"]').selectOption('new');await T().locator('[data-f="w:1"]').selectOption('new');await T().locator('[data-f="N:1"]').fill('tiền mặt');await A('next').click();assert.equal((await db(p,'sources')).length,0);await A('go').click();await p.waitForSelector('text=tạo 1 nguồn tiền');S3=await db(p,'sources');assert.equal(S3.length,1);assert.deepEqual([S3[0].name,S3[0].kind],['Tiền mặt','cash']);assert.equal((await db(p,'txns')).filter(t=>t.src===S3[0].id).length,wl['Tiền mặt']+wl.Vietcombank);
await p.click('nav button[data-k=more]');await p.click('main [data-act=imports]');await A('undoImport').click();await T().locator('text=Chưa nhập file nào').waitFor();assert.equal((await db(p,'sources')).length,0);assert.equal((await db(p,'txns')).length,0);await A('close').click();
// tên cột lạ hoặc có hai cột ngày thì không được rút gọn
await pick(file('la.csv','Ngày,Ngày tạo,Nhóm,Số tiền (đ),Ví\n15/12/2026,16/12/2026,Ăn,-1000,A\n'));assert(await T().locator('[data-f="c:amount"]').count());await A('close').click();
console.log('10k ms: đọc',t1,'xem trước',t2,'đánh dấu',t3,'ghi',t4,'nghi trùng',t5);
console.log('lỗi',errs,'ra ngoài',ext);assert(!errs.length&&!ext.length);await b.close()})().catch(e=>{console.error(e);process.exit(1)})
