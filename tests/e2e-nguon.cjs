// Biểu tượng, tiết kiệm, không tính vào tổng, gộp nhóm. BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e-nguon.cjs
const {chromium,devices}=require('playwright'),assert=require('assert'),fs=require('fs');
const D=(process.env.OUT||'/tmp/so-thu-chi-nguon/'),BASE=process.env.BASE||'http://localhost:8156/app/';fs.mkdirSync(D,{recursive:true});
const iso=(n=0)=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
(async()=>{const b=await chromium.launch(),c=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined,acceptDownloads:true,reducedMotion:'reduce'}),p=await c.newPage();p.setDefaultTimeout(4000);
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('dialog',d=>d.accept());
const T=()=>p.locator('dialog').last(),w=(n=120)=>p.waitForTimeout(n),shot=(n,full)=>p.screenshot({path:D+n+'.png',fullPage:!!full}),save=async()=>{await p.waitForTimeout(80);const k=T().locator('.kpad.up .done');if(await k.count()){await k.click();await p.waitForTimeout(250);if(await k.count()){await p.evaluate(()=>document.activeElement.blur());await p.waitForTimeout(250)}}await T().locator('[data-act=save]').click();await w()},F=(k,v)=>T().locator(`[data-f="${k}"]`).fill(String(v)),Sel=async(k,l)=>k==='cat'?(await T().locator('[data-act=catAll]').click(),await T().locator(`[data-act=pick]:text-is("${l}")`).click()):T().locator(`select[data-f="${k}"]`).selectOption({label:l});
const n=()=>p.locator('dialog').count(),close=async()=>{while(await n()){if(await p.locator('.ask').count())await p.click('.ask [data-ask=yes]');else await T().locator('[data-act=close]').first().click();await w(30)}},loi=()=>T().locator('.bad-in').innerText(),toast=()=>p.locator('#toast').last().innerText(),undo=async()=>{await p.locator('#toast button').last().click();await w()};
// số dư thật đọc thẳng từ dữ liệu
const bal=()=>p.evaluate(async()=>{const L=await import('./js/logic.js'),{S,all}=await import('./js/db.js');const r={};let total=0;for(const s of all('sources')){const x=L.balance(all('txns'),all('counts'),s.id,L.today())?.amount;r[s.name]=x;if(!s.hidden&&!s.noTotal)total+=x||0}r.total=total;return r});
const home=async()=>{await close();await p.click('nav button[data-k=home]')},sav=async()=>{await close();await p.click('nav button[data-k=more]');await p.click('main [data-act=savings]')};
const open=async name=>{await sav();await T().locator(`.row:has-text("${name}")`).first().click();await w(50)};
const over=async at=>assert(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog')].every(e=>e.scrollWidth<=innerWidth)),'tràn '+at);
await p.goto(BASE);await p.waitForSelector('text=Thêm nguồn tiền');
async function src(name,v,d,o={}){await home();await p.evaluate(()=>import(new URL('js/core.js',document.baseURI)).then(m=>m.ACT.source({})));await F('name',name);if(o.off)await T().locator('[data-f=noTotal]').check();if(o.icon){await T().locator('[data-act=icon]').click();await shot('n-icons');await T().locator(`[data-k=${o.icon}]`).click()}await F('amount',v);await T().locator('[data-k=when][data-v=other]').click();await F('date',d);await save();assert.equal(await n(),0)}
await src('Tiền mặt',2000000,iso(-20));await src('Vietcombank',50000000,iso(-20));
await src('Quỹ lớp',3000000,iso(-20),{off:true,icon:'study'});
assert.equal((await bal()).total,52000000);assert((await p.innerText('.hero')).includes('52.000.000'));assert((await p.innerText('main')).includes('không tính vào tổng'));
assert.equal(await p.evaluate(async()=>(await import('./js/db.js')).all('sources').find(s=>s.name==='Quỹ lớp').icon),'study');
// ---- mục tiêu
await sav();await shot('n-trong');await T().locator('[data-act=goalNew]').click();await F('name','Du lịch Đà Lạt');await save();assert((await loi()).includes('cần đạt'));await F('target',10000000);await F('start',1000000);await F('end',iso(200));await shot('n-goalform');await save();
let x=await bal();assert.equal(x.total,53000000);
await open('Du lịch');await T().locator('[data-act=move][data-dir="1"]').click();await F('amount',2000000);await Sel('other','Vietcombank');await shot('n-bo');await save();
x=await bal();assert.deepEqual([x.total,x['Du lịch Đà Lạt'],x.Vietcombank],[53000000,3000000,48000000]);
assert((await T().innerText()).includes('30% mục tiêu'));
await T().locator('[data-act=move][data-dir="-1"]').click();await F('amount',9000000);await Sel('other','Tiền mặt');await save();assert((await loi()).includes('chỉ còn 3.000.000'));await F('amount',500000);await F('date',iso(-3));await save();assert((await loi()).includes('bắt đầu theo dõi'));await F('date',iso());await save();
x=await bal();assert.deepEqual([x.total,x['Du lịch Đà Lạt'],x['Tiền mặt']],[53000000,2500000,2500000]);await shot('n-goal',1);
// ẩn khi còn tiền thì chặn, xoá khi còn khoản thì chặn
await T().locator('[data-act=edit]').click();await T().locator('[data-f=hidden]').check();await save();assert((await loi()).includes('Lấy hết tiền ra'));assert.equal(await T().locator('[data-act=del]').count(),0);assert((await T().innerText()).includes('không xoá được'));
// mục tiêu không nằm trong ô chọn nguồn của khoản chi, có trong khoản chuyển
await home();await p.click('.add');assert(!(await T().locator('select[data-f=src]').innerText()).includes('Đà Lạt'));await T().locator('.seg >> text=Chuyển').click();assert((await T().locator('select[data-f=dst]').innerText()).includes('Đà Lạt'));
// ---- sổ gửi trong quá khứ, nguồn chưa đếm lại
await sav();await T().locator('[data-act=depNew]').click();await F('name','Sổ 6 tháng');await F('principal',10000000);await Sel('from','Vietcombank');await F('open',iso(-5));await F('due',iso(-5));await F('rate','5,5');await save();assert((await loi()).includes('phải sau ngày gửi'));await F('open','2025-08-31');for(const [m,d] of [[1,'2025-09-30'],[3,'2025-11-30'],[6,'2026-02-28'],[12,'2026-08-31'],[24,'2027-08-31']]){await T().locator(`[data-k=term][data-v="${m}"]`).click();assert.equal(await T().locator('[data-f=due]').inputValue(),d);assert.equal(await T().locator('[data-k=term][aria-pressed=true]').getAttribute('data-v'),String(m))}
await F('open','2025-08-30');assert.equal(await T().locator('[data-f=due]').inputValue(),'2027-08-30');assert((await T().locator('[data-est]').innerText()).includes('730 ngày'));await shot('n-kyhan',1);await F('due','2027-08-29');assert.equal(await T().locator('[data-k=term][aria-pressed=true]').count(),0);await F('open',iso(-5));assert.equal(await T().locator('[data-f=due]').inputValue(),'2027-08-29');
await F('due',iso(360));
assert((await T().locator('[data-est]').innerText()).includes('550.000 đ'));await shot('n-depform');await save();
x=await bal();assert.deepEqual([x.total,x['Sổ 6 tháng'],x.Vietcombank],[53000000,10000000,38000000]);
await open('Sổ 6 tháng');await shot('n-dep',1);assert((await T().innerText()).includes('còn 360 ngày'));
// ---- đếm VCB hôm nay rồi gửi thêm trong ngày
await home();await p.click('nav button[data-k=more]');await p.click('main [data-act=counts]');await T().locator('.btn[data-act=count]').first().click();assert(!(await T().innerText()).includes('Sổ 6 tháng'),'sổ không nằm trong form đếm');await T().locator('.f:has-text("Vietcombank") [data-money]').fill('38000000');await save();
await sav();await T().locator('[data-act=depNew]').click();await F('name','Sổ hôm nay');await F('principal',8000000);await Sel('from','Vietcombank');await F('due',iso(365));await F('rate','6');await save();assert((await loi()).includes('Chọn xem số cuối ngày'));
await T().locator('.note .seg >> text=Chưa trừ').click();assert((await T().innerText()).includes('30.000.000 đ'));await T().locator('[data-ask]').scrollIntoViewIfNeeded();await shot('n-hoi');await save();
x=await bal();assert.deepEqual([x.total,x['Sổ hôm nay'],x.Vietcombank],[53000000,8000000,30000000]);
const rec=()=>p.evaluate(async()=>{const c=await import('./js/count.js');return c.openDiffs().length});assert.equal(await rec(),0);
// tất toán ngay trong ngày, cộng vào số đếm, rồi mở lại, rồi xoá
await open('Sổ hôm nay');await T().locator('[data-act=closeDep]').click();await save();assert((await loi()).includes('Nhập tiền lãi'));await F('interest',1000);await save();assert((await loi()).includes('Chọn xem số cuối ngày'));await T().locator('.note .seg >> text=Chưa cộng').click();await save();
x=await bal();assert.deepEqual([x.total,x['Sổ hôm nay'],x.Vietcombank],[53001000,0,38001000]);assert.equal(await rec(),0);
await T().locator('[data-act=reopen]').click();await p.click('.ask [data-ask=yes]');await w();x=await bal();assert.deepEqual([x.total,x['Sổ hôm nay'],x.Vietcombank],[53000000,8000000,30000000]);
await T().locator('[data-act=edit]').click();await T().locator('[data-act=del]').click();await p.click('.ask [data-ask=yes]');await w();x=await bal();assert.deepEqual([x.total,x['Sổ hôm nay'],x.Vietcombank],[53000000,undefined,38000000]);await undo();x=await bal();assert.deepEqual([x.total,x['Sổ hôm nay'],x.Vietcombank],[53000000,8000000,30000000]);
// sửa số tiền, nguồn, ngày gửi của sổ: khoản chuyển và số đếm đổi theo, hoàn tác được
const ed=async()=>{await open('Sổ hôm nay');await T().locator('[data-act=edit]').click();await w()},hn=async()=>{const x=await bal();return [x.total,x['Sổ hôm nay'],x.Vietcombank,x['Tiền mặt']]},goc=[53000000,8000000,30000000,2500000],tk=()=>p.evaluate(async()=>{const {all}=await import('./js/db.js'),s=all('sources').find(s=>s.name==='Sổ hôm nay'),l=all('txns').filter(t=>t.dst===s.id);return [l.length,l[0]?.amount,l[0]?.date===s.deposit.open,l[0]?.src===(s.deposit.from||undefined)]});
assert.deepEqual(await hn(),goc);await ed();assert.equal(await T().locator('[data-f=principal]').inputValue(),'8.000.000');assert((await T().innerText()).includes('38.000.000'));await F('principal',5000000);await shot('n-suaso',1);await save();
assert.deepEqual(await hn(),[53000000,5000000,33000000,2500000]);assert.deepEqual(await tk(),[1,5000000,true,true]);assert.equal(await rec(),0);await undo();assert.deepEqual(await hn(),goc);
await ed();await Sel('from','Tiền mặt');await F('principal',2000000);await save();assert.deepEqual(await hn(),[53000000,2000000,38000000,500000]);assert.deepEqual(await tk(),[1,2000000,true,true]);await undo();assert.deepEqual(await hn(),goc);
await ed();await T().locator('select[data-f=from]').selectOption('-');await save();assert.deepEqual(await hn(),[61000000,8000000,38000000,2500000]);assert.equal((await tk())[0],0);
await ed();await Sel('from','Vietcombank');await save();assert((await loi()).includes('Chọn xem số cuối ngày'));await T().locator('.note .seg >> text=Chưa trừ').click();await save();assert.deepEqual(await hn(),goc);assert.deepEqual(await tk(),[1,8000000,true,true]);
await ed();await F('open',iso(-3));await w();assert((await T().innerText()).includes('đã gồm khoản này'));await save();assert.deepEqual(await hn(),[61000000,8000000,38000000,2500000]);assert.deepEqual(await tk(),[1,8000000,true,true]);await undo();assert.deepEqual(await hn(),goc);
await ed();await F('name','Sổ hôm nay ');await F('rate','6,1');await save();assert.deepEqual(await hn(),goc);await ed();await T().locator('[data-f=rate]').fill('6');await save();
// chọn "đã trừ": số đếm giữ nguyên
await open('Du lịch');await T().locator('[data-act=move][data-dir="1"]').click();await F('amount',1000000);await Sel('other','Vietcombank');await T().locator('.note .seg >> text=Đã trừ').click();await save();x=await bal();assert.deepEqual([x['Du lịch Đà Lạt'],x.Vietcombank],[3500000,30000000]);await undo();assert.equal((await bal()).total,53000000);
// ---- gửi trước lần đếm: nguồn không đổi, có lời giải thích
await sav();await T().locator('[data-act=depNew]').click();await F('name','Sổ cũ có nguồn');await F('principal',1000000);await Sel('from','Vietcombank');await F('open',iso(-2));await F('due',iso(30));await F('rate','4');assert((await T().innerText()).includes('đã gồm khoản này'));await save();x=await bal();assert.deepEqual([x['Sổ cũ có nguồn'],x.Vietcombank],[1000000,30000000]);
// ---- đã gửi từ trước, đáo hạn hôm qua
await sav();await T().locator('[data-act=depNew]').click();await F('name','Sổ đáo hạn');await F('principal',20000000);await T().locator('select[data-f=from]').selectOption('-');await F('open',iso(-181));await F('due',iso(-1));await F('rate','5.5');await save();
x=await bal();assert.equal(x['Sổ đáo hạn'],20000000);assert.equal(x.total,74000000);
await home();await shot('n-home',1);assert((await p.innerText('main')).includes('Sổ đáo hạn đã đáo hạn'));await p.click('main .job:has-text("Sổ đáo hạn")');await T().locator('[data-act=closeDep]').click();assert.equal(await T().locator('[data-f=interest]').inputValue(),'542.466');
await F('interest',540000);await Sel('to','Tiền mặt');await shot('n-tattoan');await save();x=await bal();assert.deepEqual([x['Sổ đáo hạn'],x['Tiền mặt'],x.total],[0,23040000,74540000]);assert((await T().innerText()).includes('Đã tất toán'));await shot('n-daxong',1);
await undo();x=await bal();assert.deepEqual([x['Sổ đáo hạn'],x['Tiền mặt'],x.total],[20000000,2500000,74000000]);
await T().locator('[data-act=closeDep]').click();await F('interest',0);await Sel('to','Tiền mặt');await save();assert.equal((await bal()).total,74000000);
await home();assert(!(await p.innerText('main')).includes('Sổ đáo hạn đã'));
// mất mốc đầu thì đặt lại được
await p.evaluate(async()=>{const {all}=await import('./js/db.js'),{save}=await import('./js/core.js');const g=all('sources').find(s=>s.kind==='goal'),c=all('counts').find(c=>g.id in c.items);await save([['counts','del',c.id]])});
await open('Du lịch');assert((await T().innerText()).includes('Chưa rõ'));await T().locator('[data-act=rebase]').click();await w();assert.equal((await bal()).total,74000000);
await sav();await shot('n-tk');
// ---- gộp nhóm
await home();for(const [cat,v] of [['Cà phê',30000],['Cà phê',20000],['Ăn uống',70000]]){await p.click('.add');await F('amount',v);await Sel('src','Tiền mặt');await Sel('cat',cat);await save()}
await p.evaluate(async()=>{const {all}=await import('./js/db.js'),{save}=await import('./js/core.js');const c=all('cats').find(c=>c.name==='Cà phê').id;await save([['budgets','put',{id:c,amount:500000}],['recurring','put',{id:'r1',type:'out',amount:5,src:null,cat:c,start:'2099-01-01',every:1,unit:'month',done:0,note:''}]])});
const st=()=>p.evaluate(async()=>{const {all}=await import('./js/db.js');const id=n=>all('cats').find(c=>c.name===n)?.id,k=i=>i?all('txns').filter(t=>t.cat===i).length+'/'+all('recurring').filter(t=>t.cat===i).length:'-';return [k(id('Cà phê')),k(id('Ăn uống')),all('budgets').length].join(' ')});
assert.equal(await st(),'2/1 1/0 1');
await home();await shot('n-home2',1);await p.click('nav button[data-k=more]');await shot('n-them');await p.click('main [data-act=cats]');await shot('n-nhom');await T().locator('.row:has-text("Cà phê")').click();assert.equal(await T().locator('[data-act=del]').count(),0);await T().locator('[data-act=merge]').click();await save();assert((await loi()).includes('Chọn nhóm'));await Sel('to','Ăn uống');await w();assert((await T().innerText()).includes('2 khoản và 1 khoản định kỳ'));await shot('n-gop');await save();
assert.equal(await st(),'- 3/1 1');await undo();assert.equal(await st(),'2/1 1/0 1');
// thêm nhóm có biểu tượng, đổi theo tên khi đang gõ
await T().locator('[data-act=cat][data-k=out]').click();const g0=await T().locator('.pickico .badge').innerHTML();await F('name','Thú cưng');assert.notEqual(await T().locator('.pickico .badge').innerHTML(),g0);await T().locator('[data-act=icon]').click();await T().locator('[data-k=heart]').click();assert.equal(await T().locator('[data-f=name]').inputValue(),'Thú cưng');await save();
assert.equal(await p.evaluate(async()=>(await import('./js/db.js')).all('cats').find(s=>s.name==='Thú cưng').icon),'heart');
// ---- sao lưu, khôi phục, bản cũ
const before=await bal();await close();const [dl]=await Promise.all([p.waitForEvent('download'),p.click('main [data-act=backup]')]);await dl.saveAs(D+'bk.json');const bk=JSON.parse(fs.readFileSync(D+'bk.json'));
const pick=async f=>{const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('main [data-act=restore]')]);await fc.setFiles(f);await w(400);if(await p.locator('[data-act=swap]').count()){await p.click('[data-act=swap]');await w(400)}};
const old={...bk,sources:[{id:'a',name:'Ví cũ',kind:'cash',hidden:false,order:1}],counts:[{id:'k',date:iso(-3),items:{a:7000}}],txns:[],recurring:[],budgets:[],cats:[{id:'out-0',name:'Ăn uống',kind:'out'}],meta:[]};fs.writeFileSync(D+'old.json',JSON.stringify(old));await pick(D+'old.json');assert((await toast()).includes('Đã khôi phục'));assert.equal((await bal()).total,7000);
await pick(D+'bk.json');assert.deepEqual(await bal(),before);const bad=structuredClone(bk);delete bad.sources.find(s=>s.kind==='deposit').deposit;fs.writeFileSync(D+'bad.json',JSON.stringify(bad));await pick(D+'bad.json');assert((await toast()).includes('hỏng'));assert.deepEqual(await bal(),before);
// ---- 320px, tối
await p.setViewportSize({width:320,height:640});await p.emulateMedia({colorScheme:'dark'});
await home();await over('home');await shot('n320-home',1);await sav();await over('tk');await shot('n320-tk');await T().locator('.row:has-text("Sổ 6 tháng")').first().click();await over('sổ');await shot('n320-so');await T().locator('[data-act=closeDep]').click();await over('tất toán');await shot('n320-tattoan');await open('Du lịch');await over('mục tiêu');await shot('n320-goal');await T().locator('[data-act=move][data-dir="1"]').click();await Sel('other','Vietcombank');await over('bỏ');await close();
await p.click('nav button[data-k=book]');await over('sổ gd');await p.evaluate(()=>document.querySelector('#book .day').scrollIntoView());await shot('n320-book');await p.click('nav button[data-k=more]');await over('thêm');await p.click('main [data-act=sources]');await over('nguồn');await shot('n320-nguon');await sav();await T().locator('[data-act=depNew]').click();await over('kỳ hạn');await T().locator('[data-k=term]').first().scrollIntoViewIfNeeded();await shot('n320-kyhan');
console.log('xong, lỗi',errs);assert.deepEqual(errs,[]);await b.close()})().catch(e=>{console.error(e);process.exit(1)});
