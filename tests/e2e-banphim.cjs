// Bàn phím tiền, form ghi khoản, hỏi số đếm. BASE=http://localhost:PORT/app/ OUT=/thu/muc/ node tests/e2e-banphim.cjs
const {chromium,devices}=require('playwright'),assert=require('assert'),fs=require('fs');
const D=process.env.OUT||'/tmp/so-thu-chi-banphim/',BASE=process.env.BASE||'http://localhost:8171/app/';fs.mkdirSync(D,{recursive:true});
const iso=(n=0)=>{const d=new Date();d.setDate(d.getDate()+n);return d.toLocaleDateString('sv')};
(async()=>{const br=await chromium.launch(),errs=[],ext=[];
async function open(data,o={}){const c=await br.newContext({...devices['iPhone 13'],viewport:{width:390,height:844},defaultBrowserType:undefined,serviceWorkers:'block',reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write'],...o}),p=await c.newPage();p.setDefaultTimeout(4000);
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!m.text().includes("'waiting'")&&errs.push(m.text()));p.on('dialog',d=>d.accept());c.on('request',r=>{if(!r.url().startsWith(new URL(BASE).origin)&&!/^(data|blob):/.test(r.url()))ext.push(r.url())});
await p.goto(BASE);await p.waitForSelector('text=Thêm nguồn tiền');await p.evaluate(async d=>{const m=await import('./js/db.js');await m.replaceAll({cats:m.all('cats'),...d})},data);await p.reload();await p.waitForSelector('.add');
const x={c,p,T:()=>p.locator('dialog').last(),shot:n=>p.screenshot({path:D+n+'.png'}),up:()=>p.locator('.kpad.up').count(),toast:()=>p.locator('#toast').innerText(),
F:k=>k==='cat'?{selectOption:async v=>{if(await x.up()){await x.T().locator('.kpad .done').tap();await p.waitForTimeout(60)}await x.act('catAll').tap();await x.act('pick',`[data-id="${v}"]`).tap()}}:x.T().locator(`[data-f="${k}"]`),key:async(...l)=>{for(const k of l)await p.tap(`[data-n="${k}"]`)},val:(k='amount')=>x.F(k).inputValue(),act:(a,e='')=>x.T().locator(`[data-act=${a}]${e}`).first(),
save:async()=>{const k=x.T().locator('.kpad.up .done');if(await k.count()){await k.tap();await p.waitForTimeout(250)}await x.T().locator('[data-act=save]').tap();await p.waitForTimeout(150)},bad:()=>x.T().locator('.bad-in').innerText(),ans:async(n,i=0)=>{await x.T().locator('[data-cnt] .note').nth(i).locator(`[data-v=${n}]`).tap()},
db:()=>p.evaluate(async()=>{const {S}=await import('./js/db.js');return Object.fromEntries(Object.entries(S).map(([k,m])=>[k,[...m.values()]]))}),
bal:()=>p.evaluate(async()=>{const L=await import('./js/logic.js'),{all}=await import('./js/db.js'),{openDiffs}=await import('./js/count.js'),r={};r.total=0;for(const s of all('sources')){r[s.id]=L.balance(all('txns'),all('counts'),s.id,L.today())?.amount??null;r.total+=r[s.id]||0}r.lech=openDiffs().length;return r})};return x}
const src=(id,name,kind='bank',order=1)=>({id,name,kind,hidden:false,order}),t=(id,type,amount,n,cat,x={})=>({id,t:1e12,type,amount,date:iso(n),src:'tm',cat,note:'',excl:false,...x});
const S3=[src('tm','Tiền mặt','cash'),src('nh','Vietcombank','bank',2),src('vi','Momo','ewallet',3)];

async function pad(){
  const {c,p,T,F,shot,up,key,val,act,save,bad,db,toast}=await open({sources:S3,counts:[{id:'c0',date:iso(-90),items:{tm:9e6,nh:9e6,vi:9e6}}],txns:[t('a','out',45000,-2,'out-0'),t('b','out',45000,-3,'out-0'),t('c','out',45000,-4,'out-0'),t('d','out',30000,-4,'out-1'),t('d2','out',30000,-4,'out-1'),t('e','in',7e6,-5,'in-0'),t('l','lend',1700000,-9,'',{person:'Hà',src:'nh'}),t('l2','lend',200000,-9,'',{person:'An'})]});
  // ghi khoản thường ngày: 3 chạm cộng gõ số, không cuộn
  await p.tap('.add');await p.waitForTimeout(300);assert.equal(await up(),1);assert.equal(await p.evaluate(()=>document.activeElement.inputMode),'none');
  const chips=await T().locator('.chips').boundingBox(),kp=await p.locator('.kpad').boundingBox();assert(chips.y+chips.height<=kp.y,'nhóm phải nằm trên bàn phím');assert.equal(Math.round(kp.y+kp.height),844);
  const want=['C','÷','×','del','7','8','9','−','4','5','6','+','1','2','3','ok','0','00','000'];assert.deepEqual(await p.locator('.kgrid button').evaluateAll(l=>l.map(b=>b.dataset.n)),want);
  const okb=await p.locator('[data-n=ok]').boundingBox(),k3=await p.locator('[data-n="3"]').boundingBox();assert(okb.height>k3.height*2);
  assert(await p.locator('.kpad button').evaluateAll(l=>l.every(b=>b.getBoundingClientRect().height>=44&&b.getBoundingClientRect().width>=44)));
  assert(await p.locator('.kgrid button').evaluateAll(l=>l.every(b=>getComputedStyle(b).touchAction==='none'&&b.innerText.trim()+(b.ariaLabel||''))));
  assert.deepEqual(await p.locator('.hints button').allInnerTexts(),['45.000','30.000']);await shot('1-moi');
  await key('3','5','000');assert.equal(await val(),'35.000');await T().locator('.chips [data-v=out-0]').tap();await p.waitForTimeout(250);assert.equal(await up(),0);assert.equal(await T().evaluate(d=>d.scrollTop),0);
  assert.equal(await T().locator('button:text-is("Lưu")').count(),1);await act('save').tap();await p.waitForTimeout(150);assert.match(await toast(),/Đã ghi 35.000 đ\nĂn uống, Tiền mặt\n/);assert.equal((await db()).txns.at(-1).amount,35000); // nguồn hay dùng nhất, dù chưa từng ghi tay (U6)
  await p.tap('#toast button');assert.equal(await T().locator('h2').innerText(),'Sửa khoản');assert.equal(await up(),0);assert.equal(await val(),'35.000');
  for(const a of ['del','dup']){const b=await act(a).boundingBox();assert(b.y+b.height<844,a+' phải thấy không cần cuộn')}
  await act('close').tap();assert.equal(await p.locator('dialog').count(),0);
  // phép tính
  await p.tap('.add');await key('4','5','000','+');assert.equal(await val(),'45.000 +');await key('3','0','000');assert.equal(await val(),'45.000 + 30.000');assert.equal(await T().locator('output').innerText(),'= 75.000 đ');await shot('2-tinh');
  await key('del','del','del','del','del','del');assert.equal(await val(),'45.000');await key('×','3','÷','2','ok');assert.equal(await val(),'67.500');assert.equal(await up(),0);
  await F('amount').tap();assert.equal(await up(),1);await key('+','×','÷');assert.equal(await val(),'67.500 ÷');await key('0');assert.match(await T().locator('output').innerText(),/chia được cho 0/);await key('ok');assert.equal(await up(),1,'sai thì không đóng');
  await key('C','1','0','000','÷','3','ok');assert.equal(await val(),'3.333');await F('amount').tap();await key('−','ok');assert.equal(await val(),'3.333','bỏ dấu thừa');
  assert.equal(await p.locator('dialog').count(),1,'Xong không tự lưu');assert.equal((await db()).txns.length,9);
  // gợi ý theo loại và nhóm; nối sau dấu tính
  await F('amount').tap();await p.locator('.hints button').first().tap();assert.equal(await val(),'45.000');await key('+');await p.locator('.hints button >> text=30.000').tap();assert.equal(await val(),'45.000 + 30.000');
  await T().locator('.seg >> text=Thu').first().tap();assert.equal(await up(),1);assert.equal(await val(),'45.000 + 30.000','đổi loại giữ phép tính');assert.equal(await p.evaluate(()=>document.activeElement.dataset.f),'amount');assert.deepEqual(await p.locator('.hints button').allInnerTexts(),['7.000.000']);
  await T().locator('.seg >> text=Chuyển').tap();assert.equal(await p.locator('.hints').isVisible(),false,'không có dữ liệu thì ẩn hàng');await T().locator('.seg >> text=Chi').first().tap();
  await key('C');await T().locator('.chips [data-v=out-1]').tap();assert.equal(await up(),1,'chưa có số thì vẫn mở');assert.deepEqual(await p.locator('.hints button').allInnerTexts(),['30.000','45.000','35.000']);
  // nhấn giữ xoá, bàn phím rời, dán, con trỏ
  await key('1','2','3','4','5','6');const d=await p.locator('[data-n=del]').boundingBox();await p.mouse.move(d.x+9,d.y+9);await p.mouse.down();await p.waitForTimeout(1100);await p.mouse.up();assert.equal(await val(),'');
  await p.keyboard.type('12*3');assert.equal(await val(),'12 × 3');await p.keyboard.press('Backspace');await p.keyboard.press('Backspace');assert.equal(await val(),'12');await p.keyboard.press('Enter');assert.equal(await up(),0);assert.equal(await p.locator('dialog').count(),1);
  await F('amount').tap();await key('C');const paste=async s=>{await p.evaluate(s=>navigator.clipboard.writeText(s),s);await p.keyboard.press('Control+V')};await paste('1,250,000 VND');assert.equal(await val(),'1.250.000');await key('C');await paste('45.000 đ');assert.equal(await val(),'45.000');
  await F('amount').evaluate(i=>i.setSelectionRange(1,1));await key('9');assert.equal(await val(),'495.000');await key('del');assert.equal(await val(),'45.000');
  await F('amount').evaluate(i=>i.setSelectionRange(6,6));await p.waitForTimeout(500);await p.locator('[data-n="7"]').evaluate(b=>b.click());assert.equal(await val(),'450.007','trình đọc màn hình bấm một lần ăn một lần');
  // sang ô chữ, bấm ra ngoài
  await F('note').tap();await p.waitForTimeout(100);assert.equal(await up(),0);assert.equal(await p.evaluate(()=>document.activeElement.dataset.f),'note');await F('amount').tap();await p.waitForTimeout(60);assert.equal(await up(),1);await T().locator('h2').tap();await p.waitForTimeout(60);assert.equal(await up(),0);
  // hỏi trước khi bỏ
  await act('close').tap();assert.match(await p.innerText('.ask'),/Bỏ những gì vừa nhập/);await p.tap('[data-ask=no]');assert.equal(await val(),'450.007');await p.keyboard.press('Escape');await p.tap('[data-ask=yes]');assert.equal(await p.locator('dialog').count(),0);
  await p.tap('.add');await T().locator('.seg >> text=Thu').first().tap();await act('close').tap();assert.equal(await p.locator('dialog').count(),0,'chưa nhập gì thì không hỏi');
  // lỗi tại ô
  await p.tap('.add');await save();assert.match(await bad(),/Nhập số tiền/);assert.equal(await up(),1);assert.equal(await F('amount').getAttribute('aria-invalid'),'true');assert.equal(await p.locator('#toast').count(),0);await key('5');assert.equal(await T().locator('.bad-in').count(),0);await key('000');
  await save();assert.match(await bad(),/Chọn nhóm/);await T().locator('.chips [data-v=out-0]').tap();assert.equal(await T().locator('.bad-in').count(),0);
  // nhóm khác, thêm chi tiết
  await F('cat').selectOption('out-7');assert.match(await T().locator('.other[aria-pressed=true]').innerText(),/Gia đình/);assert.equal(await F('person').isVisible(),false);await T().locator('summary').tap();await F('person').fill('Lan');await F('cat').selectOption('out-0');assert.equal(await F('person').isVisible(),true,'vẽ lại vẫn mở');await F('date').fill(iso(2));await save();assert.match(await toast(),/mới tính vào số dư/);
  await p.tap('#toast button');assert.equal(await F('person').isVisible(),true);await act('dup').tap();assert.equal(await T().locator('h2').innerText(),'Bản sao');await act('close').tap();
  // thu nợ
  await p.tap('.add');await T().locator('.seg >> text=Vay nợ').tap();await T().locator('.seg >> text=Thu nợ').tap();assert.deepEqual((await T().locator('[data-act=who]').allInnerTexts()).map(s=>s.replace(/\s+/g,' ')),['Hà 1.700.000 đ','An 200.000 đ']);
  await act('who','[data-name=An]').tap();assert.equal(await val(),'200.000');await act('who','[data-name="Hà"]').tap();assert.equal(await val(),'1.700.000');assert.equal(await F('loan').inputValue(),'l');assert.match(await T().locator('[data-owed]').innerText(),/Hà còn nợ 1.700.000 đ/);assert.equal(await F('src').inputValue(),'','thu nợ thì tự chọn nguồn');await shot('3-thuno');
  await F('amount').fill('9000000');const n=(await db()).txns.length;await save();assert.match(await bad(),/Hà chỉ còn nợ 1.700.000 đ/);assert.equal(await p.locator('.ask').count(),0);assert.equal((await db()).txns.length,n);
  await c.close();
}
async function other(){ // số âm, đổi giữa các ô tiền, màn nhỏ, nền tối, 10.000 khoản
  const {c,p,T,F,shot,up,key,val,save,db,act}=await open({sources:S3,counts:[],txns:Array.from({length:10000},(_,i)=>t('x'+i,'out',1000*(1+i%97),-i%500,'out-'+i%9))},{viewport:{width:320,height:568},colorScheme:'dark'});
  const ms=await p.evaluate(async()=>{const L=await import('./js/logic.js'),{all}=await import('./js/db.js'),a=performance.now();for(let i=0;i<10;i++)L.amountHints(all('txns'),{type:'out',cat:'out-3'},L.today());return (performance.now()-a)/10});console.log('gợi ý trên 10.000 khoản, ms',ms.toFixed(1));assert(ms<60);
  await p.tap('.add');await p.waitForTimeout(300);assert.equal(await p.locator('.hints button').count(),8);const kp=await p.locator('.kpad').boundingBox(),ch=await T().locator('.chips button').first().boundingBox(),am=await F('amount').boundingBox(),bar=await T().locator('.bar').boundingBox();assert(ch.y+ch.height<=kp.y,'thấy hàng nhóm đầu');assert(am.y>=bar.y+bar.height&&kp.y+kp.height<=568.5);
  assert(await p.locator('.kpad button').evaluateAll(l=>l.every(b=>b.getBoundingClientRect().height>=44&&b.getBoundingClientRect().width>=44)));assert(await T().evaluate(d=>d.scrollWidth<=innerWidth));await shot('4-320-toi');
  await key('7','7','000','+','8','8','000');const a=await F('amount').boundingBox();assert(a.y>=bar.height&&a.y+a.height<=kp.y);await shot('5-320-tinh');await T().locator('.chips button').first().tap();assert.equal(await val(),'165.000');await act('close').tap();await p.tap('[data-ask=yes]');
  await p.evaluate(async()=>{const {ACT}=await import('./js/core.js');ACT.count({})});
  for(const k of ['v:tm','v:nh','v:vi']){await F(k).tap();await p.waitForTimeout(120);assert.equal(await up(),1,k);assert(await F(k).evaluate(i=>{const r=i.getBoundingClientRect();return r.top>=document.querySelector('dialog .bar').getBoundingClientRect().bottom&&r.bottom<=document.querySelector('.kpad').getBoundingClientRect().top}),k+' bị che')}
  assert.equal(await p.locator('.hints').isVisible(),false);await shot('6-320-dem');await key('−','5','0','000','+','2','0','000');assert.equal(await val('v:vi'),'−50.000 + 20.000');await F('v:nh').tap();assert.equal(await val('v:vi'),'−30.000','sang ô khác thì chốt phép tính');assert.equal(await up(),1);await key('9');await save();const it=(await db()).counts[0].items;assert.deepEqual(it,{nh:9,vi:-30000});
  await c.close();
}
async function cu(){ // số có sẵn: gõ số mới thì thay, dấu tính thì tính tiếp, xoá lùi thì xoá từng số
  const {c,p,T,F,shot,up,key,val,db,act}=await open({sources:[...S3,{...src('gui','Sổ gửi','deposit',4),deposit:{principal:1e7,rate:5.5,open:iso(-30),due:iso(150),from:null,base:null}}],counts:[{id:'c0',date:iso(-9),items:{tm:9e6,nh:9e6,gui:1e7}}],txns:[t('a','out',45000,-2,'out-0'),t('b','out',30000,-3,'out-0'),t('l','lend',1700000,-9,'',{person:'Hà'}),t('l2','lend',200000,-9,'',{person:'An'})]});
  const old=(k='amount')=>F(k).evaluate(i=>i.closest('.amt').dataset.old||''),go=(n,d={})=>p.evaluate(async([n,d])=>{(await import('./js/core.js')).ACT[n](d)},[n,d]),shut=async()=>{await act('close').tap();if(await p.locator('[data-ask=yes]').count())await p.tap('[data-ask=yes]')},again=async(k='amount')=>{if(await up())await key('ok');await p.waitForTimeout(250);await F(k).tap();assert.equal(await old(k),await val(k))};
  assert.equal(await p.locator('.kpad').count(),0);await go('tx',{id:'a'});assert.equal(await up(),0);await F('amount').tap();assert.equal(await old(),'45.000');assert.equal(await p.locator('[data-n="00"]').getAttribute('aria-label'),'Hai số không');assert.match(await p.locator('.kpad [role=status]').innerText(),/Gõ số mới để thay 45.000/);await p.waitForTimeout(300);await shot('8-so-cu');
  await key('6');assert.equal(await val(),'6');assert.equal(await old(),'');await key('00','000');assert.equal(await val(),'600.000');
  await again();await key('+','5','000','ok');assert.equal(await val(),'605.000');await again();await key('del');assert.equal(await val(),'60.500');await key('7');assert.equal(await val(),'605.007');
  await again();await key('000');assert.equal(await val(),'0');await key('00','5');assert.equal(await val(),'5');await key('+','00');assert.equal(await val(),'5 + 0');await key('9');assert.equal(await val(),'5 + 9');
  await again();assert.equal(await val(),'14');await p.locator('.hints button').first().tap();assert.equal(await val(),'45.000');await key('00');assert.equal(await val(),'4.500.000');
  // chạm lần hai, phím mũi tên: gõ chèn
  await again();await F('amount').tap();assert.equal(await old(),'');await F('amount').evaluate(i=>i.setSelectionRange(1,1));await key('9');assert.equal(await val(),'49.500.000');
  await again();await p.waitForTimeout(700);assert.equal(await old(),'49.500.000');await p.keyboard.press('ArrowLeft');await p.waitForTimeout(60);assert.equal(await old(),'');await p.keyboard.type('1');assert.equal(await val(),'495.000.010');
  // bàn phím rời, kể cả dấu phẩy và chữ lạ
  await again();await p.keyboard.type(',a.');assert.equal(await val(),'495.000.010');assert.notEqual(await old(),'');await p.keyboard.type('12,5');assert.equal(await val(),'125');await again();await p.keyboard.type('*2');assert.equal(await val(),'125 × 2');await again();await p.keyboard.press('Backspace');assert.equal(await val(),'25');
  const paste=async s=>{await again();await p.evaluate(s=>navigator.clipboard.writeText(s),s);await p.keyboard.press('Control+V');return val()};
  for(const [a,b] of [['1.200.000','1.200.000'],['1,200,000','1.200.000'],['45.000 đ','45.000'],['1.250.000,5','1.250.001'],['1,250,000.00','1.250.000'],['abc','1.250.000']])assert.equal(await paste(a),b,a);
  await again();await key('×');await p.evaluate(()=>navigator.clipboard.writeText('1,5'));await p.keyboard.press('Control+V');assert.equal(await val(),'1.875.000');await again();await p.keyboard.insertText('1.200.000,4');assert.equal(await val(),'1.200.000');
  // đang gõ dở mà đổi loại: không mất số. Số cũ chưa đụng tới thì đổi loại xong vẫn thay được
  await key('C','4','5');await T().locator('.seg >> text=Thu').first().tap();assert.equal(await up(),1);await key('6');assert.equal(await val(),'456');await key('+');await T().locator('.seg >> text=Chuyển').first().tap();await key('4');assert.equal(await val(),'456 + 4');
  await again();await T().locator('.seg >> text=Chi').first().tap();assert.equal(await up(),1);assert.equal(await old(),'460');await key('7');assert.equal(await val(),'7');await shut();assert.equal((await db()).txns.find(x=>x.id==='a').amount,45000);
  // bấm tên người nợ điền số
  await p.tap('.add');await T().locator('.seg >> text=Vay nợ').tap();await T().locator('.seg >> text=Thu nợ').tap();await act('who','[data-name=An]').tap();assert.equal(await val(),'200.000');await again();await act('who','[data-name="Hà"]').tap();assert.equal(await val(),'1.700.000');await again();await key('5','00','000');assert.equal(await val(),'500.000');await act('who','[data-name=An]').tap();assert.equal(await val(),'500.000','số tự gõ thì giữ');
  await again();await key('C','2','00','000');await act('who','[data-name="Hà"]').tap();await p.waitForTimeout(120);assert.equal(await val(),'1.700.000','đóng bàn phím không ghi đè số vừa điền');await shut();
  // các màn khác, và lãi suất vẫn nhập được số lẻ
  await go('source',{});await F('amount').tap();await key('−','5','00','ok');assert.equal(await val(),'−500');await again();await key('8');assert.equal(await val(),'8');await shut();
  await go('count');await F('v:tm').tap();await key('7','000');await F('v:nh').tap();await key('3');await F('v:tm').tap();assert.equal(await old('v:tm'),'7.000');assert.equal(await old('v:nh'),'');await key('9');assert.equal(await val('v:tm'),'9');await shut();
  await go('budget',{});await F('amount').tap();await key('1','000','ok');await again();await key('2');assert.equal(await val(),'2');await shut();
  await go('goalNew');await F('target').tap();await key('1','000');await F('start').tap();await F('target').tap();await key('2');assert.equal(await val('target'),'2');await shut();
  await go('depNew');await F('principal').tap();await key('1','0','000','000');await F('rate').tap();await p.waitForTimeout(120);assert.equal(await up(),0);assert.equal(await F('rate').getAttribute('inputmode'),'decimal');await p.keyboard.type('5,5');assert.equal(await val('rate'),'5,5');await again('principal');await key('2','0','000','000');assert.equal(await val('principal'),'20.000.000');assert.equal(await val('rate'),'5,5');await shut();
  await c.close();
}
async function anh(){ // ảnh số cũ ở màn nhỏ, nền tối, số dài
  for(const [w,h,m] of [[320,568,'dark'],[320,568,'light'],[390,844,'dark']]){const {c,p,T,F,shot}=await open({sources:S3,counts:[{id:'c0',date:iso(),items:{tm:-1234567890,nh:9e6,vi:5}}],txns:[t('a','out',45000,-2,'out-0'),t('z','out',9999999999999,-3,'out-0')]},{viewport:{width:w,height:h},colorScheme:m});
    const go=(n,d)=>p.evaluate(async([n,d])=>{(await import('./js/core.js')).ACT[n](d)},[n,d]),n=[w,m].join('-');
    for(const id of ['a','z']){await go('tx',{id});await F('amount').tap();await p.waitForTimeout(300);await shot(`9-${n}-${id}`);
      const g=await F('amount').evaluate(i=>{const a=i.closest('.amt'),s=getComputedStyle(a,'::before');return{w:parseFloat(s.width),in:a.clientWidth-39,over:document.querySelector('dialog').scrollWidth-innerWidth,fs:[s.fontSize,getComputedStyle(i).fontSize]}});assert(g.w>20&&g.w<=g.in&&g.over<=0,JSON.stringify(g));assert.equal(g.fs[0],g.fs[1]);await T().locator('[data-n=ok]').tap();await p.waitForTimeout(250);await T().locator('[data-act=close]').first().tap()}
    await go('count',{});await F('v:tm').tap();await p.waitForTimeout(300);await shot(`9-${n}-dem`);await c.close()}
}
async function lock(){
  const {c,p,F,up,key,val}=await open({sources:S3,counts:[],txns:[]});
  await p.evaluate(async()=>{const m=await import('./js/lockstore.js');await m.setPin('135790')});await p.tap('.add');await key('4','2');assert.equal(await up(),1);
  await p.evaluate(async()=>(await import('./js/lock.js')).lockNow());await p.waitForTimeout(120);assert(await p.evaluate(()=>{const k=document.querySelector('.kpad');return !k||getComputedStyle(k).visibility==='hidden'}),'khoá thì không thấy bàn phím tiền');
  await p.keyboard.type('135790');await p.waitForFunction(()=>!document.querySelector('#lock'));assert.equal(await val(),'42');await F('amount').tap();await key('+','8');assert.equal(await val(),'42 + 8');await c.close();
}
async function counted(){
  const {c,p,T,F,shot,save,bad,db,bal,act,ans,toast}=await open({sources:S3,counts:[{id:'c1',date:iso(-30),items:{vi:1e6}},{id:'c2',date:iso(),items:{tm:2e6,nh:2e7}}],txns:[t('cu','out',50000,0,'out-0')],recurring:[{id:'r1',type:'out',amount:300000,src:'nh',cat:'out-3',start:iso(),every:1,unit:'month',done:0,note:'dk'}]});
  const goc={tm:2e6,nh:2e7,vi:1e6,total:23e6,lech:0};assert.deepEqual(await bal(),goc);
  const undo=async()=>{await p.tap('#toast button');await p.waitForTimeout(150)},add=async(amt,o={})=>{await p.tap('.add');if(o.type)await T().locator('.seg >> text='+o.type).first().tap();await F('amount').fill(String(amt));for(const k of ['src','dst','cat'])if(o[k])await F(k).selectOption(o[k]);if(o.date)await F('date').fill(o.date)},last=async()=>(await db()).txns.sort((a,b)=>b.t-a.t)[0],edit=async id=>{await p.evaluate(async id=>{const {ACT}=await import('./js/core.js');ACT.tx({id})},id)},ask=()=>T().locator('[data-cnt] .note').count(),on=()=>T().locator('[data-cnt] [aria-pressed=true]').evaluateAll(l=>l.map(b=>b.dataset.v)),cnt=()=>T().locator('[data-cnt]').innerText();
  // B1: chuyển từ nguồn đã đếm hôm nay sang nguồn chưa đếm
  await add(5e6,{type:'Chuyển',src:'nh',dst:'vi'});assert.equal(await ask(),1);assert.match(await T().locator('[data-cnt]').innerText(),/Số dư Vietcombank bạn nhập hôm nay đã trừ khoản này chưa/);await save();assert.match(await bad(),/Chọn Đã trừ hoặc Chưa trừ cho số dư Vietcombank bạn nhập/);await ans('no');assert.match(await T().locator('[data-cnt]').innerText(),/15.000.000 đ/);await T().locator('[data-cnt]').scrollIntoViewIfNeeded();await shot('7-hoi');await save();
  assert.match(await toast(),/Số dư Vietcombank thành 15.000.000 đ/);assert.deepEqual(await bal(),{tm:2e6,nh:15e6,vi:6e6,total:23e6,lech:0});const ck=(await last()).id;
  // chuyển giữa hai nguồn cùng đếm: hỏi riêng từng nguồn
  await add(1e6,{type:'Chuyển',src:'nh',dst:'tm'});assert.equal(await ask(),2);await ans('no',0);await ans('no',1);await save();assert.deepEqual(await bal(),{tm:3e6,nh:14e6,vi:6e6,total:23e6,lech:0});const ck2=(await last()).id;
  // xoá khoản đầu trước khoản sau, hoàn tác
  await edit(ck);assert.equal(await T().locator('[data-cnt] [data-v=no]').getAttribute('aria-pressed'),'true');await act('del').tap();await p.waitForTimeout(150);assert.deepEqual(await bal(),{tm:3e6,nh:19e6,vi:1e6,total:23e6,lech:0});await undo();assert.deepEqual(await bal(),{tm:3e6,nh:14e6,vi:6e6,total:23e6,lech:0});
  // sửa tiền, nguồn, ngày, câu trả lời
  await edit(ck);await F('amount').fill('2000000');assert.match(await T().locator('[data-cnt]').innerText(),/17.000.000 đ/);await save();assert.deepEqual(await bal(),{tm:3e6,nh:17e6,vi:3e6,total:23e6,lech:0});
  await edit(ck);await F('note').fill('x');await save();assert.equal((await bal()).nh,17e6);
  await edit(ck);await F('src').selectOption('tm');assert.equal(await ask(),1);await save();assert.match(await bad(),/Đã trừ/);await ans('no');await save();assert.deepEqual(await bal(),{tm:1e6,nh:19e6,vi:3e6,total:23e6,lech:0});
  await edit(ck);await F('date').fill(iso(-1));assert.equal(await ask(),0);await save();assert.equal((await bal()).tm,3e6);assert.equal((await db()).txns.find(t=>t.id===ck).counted,undefined);
  await edit(ck2);await ans('yes',0);await ans('yes',1);await save();let b=await bal();assert.deepEqual([b.tm,b.nh],[2e6,2e7]);await edit(ck2);await act('del').tap();await p.waitForTimeout(100);b=await bal();assert.deepEqual([b.tm,b.nh],[2e6,2e7]);await edit(ck);await act('del').tap();await p.waitForTimeout(100);assert.deepEqual(await bal(),goc);
  // V1: chi ngay ngày tạo nguồn; ngày khác không hỏi; nhân bản không mang theo
  await add(50000,{src:'tm',cat:'out-0',date:iso(-1)});assert.equal(await ask(),0);await F('date').fill(iso());assert.equal(await ask(),1);await ans('no');await save();assert.equal((await bal()).tm,1950000);const v1=(await last()).id;
  await edit(v1);await act('dup').tap();assert.deepEqual(await on(),['no'],'nhân bản là khoản mới nên chọn sẵn câu vừa trả lời');await act('close').tap();
  await add(100000,{type:'Thu',src:'tm',cat:'in-0'});assert.match(await T().locator('[data-cnt]').innerText(),/đã cộng khoản này chưa/);await ans('no');await save();assert.equal((await bal()).tm,2050000);const v2=(await last()).id;
  // khoản cũ có trước lúc đếm: coi như đã gồm
  await edit('cu');assert.equal(await T().locator('[data-cnt] [data-v=yes]').getAttribute('aria-pressed'),'true');await act('close').tap();
  // làm nhiều khoản ở Sổ
  const bulk=async(ids,fn)=>{await p.evaluate(async ids=>{const {U,render}=await import('./js/core.js');U.tab='book';U.sel=new Set(ids);render()},ids);await fn();await p.waitForTimeout(200)};
  await bulk([v1,v2],()=>p.tap('[data-act=bulkDel]'));assert.equal((await bal()).tm,2e6);await undo();assert.equal((await bal()).tm,2050000);
  await bulk([v1],async()=>{await p.tap('[data-act=bulkSrc]');await F('src').selectOption('vi');await save()});b=await bal();assert.deepEqual([b.tm,b.vi],[2100000,950000]);assert(!(await db()).txns.find(t=>t.id===v1).counted.length);await undo();b=await bal();assert.deepEqual([b.tm,b.vi],[2050000,1e6]);await p.evaluate(async()=>{const {U,render}=await import('./js/core.js');U.sel=null;render()});
  // đếm lại rồi mới xoá: không đụng số mới, có báo
  await p.evaluate(async()=>{const {ACT}=await import('./js/core.js');ACT.count({})});await F('v:tm').fill('1234000');await save();await edit(v1);assert.equal(await T().locator('[data-cnt] [data-v=yes]').getAttribute('aria-pressed'),'true');await act('del').tap();await p.waitForTimeout(150);assert.equal((await bal()).tm,1234000);assert.match(await toast(),/đã đổi sau đó/);
  // định kỳ rơi đúng ngày đã đếm: mở form để hỏi, hoàn tác trả cả số đếm
  await p.evaluate(async()=>{const {ACT}=await import('./js/core.js');ACT.recurring({})});await act('post').tap();assert.equal(await T().locator('h2').innerText(),'Ghi khoản định kỳ');await ans('no');await save();assert.equal((await bal()).nh,19700000);await undo();b=await db();assert.equal((await bal()).nh,2e7);assert.equal(b.recurring[0].done,0);await act('close').tap();
  // ghi khoản quên: không hỏi. Nguồn chưa rõ: không hỏi
  await p.evaluate(async()=>{const {save}=await import('./js/core.js'),{all}=await import('./js/db.js');const c=all('counts').find(c=>c.id==='c1');await save([['counts','put',{...c,items:{...c.items,tm:5e6}}]])});
  await p.evaluate(async id=>{const {ACT}=await import('./js/core.js');ACT.recon({id,src:'tm'})},'c2');await act('missing').tap();assert.equal(await ask(),0);await F('cat').selectOption('out-0');await save();assert.equal((await bal()).tm,1234000);assert.equal((await bal()).lech,0);await act('close').tap();
  await add(1000,{src:'?',cat:'out-0'});assert.equal(await ask(),0);await save();
  // sao lưu
  assert.deepEqual(await p.evaluate(async()=>{const B=await import('./js/backup.js'),{STORES,all}=await import('./js/db.js'),mk=()=>JSON.parse(JSON.stringify({app:'so-thu-chi',version:1,...Object.fromEntries(STORES.map(s=>[s,all(s)]))})),o=mk(),x=mk();o.txns.forEach(t=>delete t.counted);o.counts.forEach(c=>delete c.auto);x.txns[0].counted=5;return [B.validBackup(mk()),B.validBackup(o),B.validBackup(x)]}),[true,true,false]);
  await c.close();
}
async function nho(){ // chạy riêng bằng e2e-nho.cjs vì bài này đã dài. nhớ câu trả lời gần nhất trong ngày
  const {c,p,T,F,shot,save,bad,db,bal,act,ans,toast}=await open({sources:S3,counts:[{id:'c1',date:iso(-1),items:{tm:5e6}},{id:'c2',date:iso(),items:{tm:2e6,nh:2e7}}],txns:[],recurring:[{id:'r1',type:'out',amount:300000,src:'nh',cat:'out-3',start:iso(),every:1,unit:'month',done:0,note:'dk'}]});
  const on=()=>T().locator('[data-cnt] [aria-pressed=true]').evaluateAll(l=>l.map(b=>b.dataset.v)),cnt=()=>T().locator('[data-cnt]').innerText(),close=async()=>{await act('close').tap();if(await p.locator('.ask').count())await p.tap('[data-ask=yes]')},
  add=async(amt,o={})=>{await p.tap('.add');if(o.type)await T().locator('.seg >> text='+o.type).first().tap();await F('amount').fill(String(amt));for(const k of ['src','dst','cat'])if(o[k])await F(k).selectOption(o[k]);if(o.date)await F('date').fill(o.date)},last=async()=>(await db()).txns.sort((a,b)=>b.t-a.t)[0],edit=id=>p.evaluate(async id=>{const {ACT}=await import('./js/core.js');ACT.tx({id})},id),dem=async v=>{await p.evaluate(async()=>{const {ACT}=await import('./js/core.js');ACT.count({})});await F('v:tm').fill(String(v));await save();await act('close').tap()}; // có chỗ lệch nên app mở màn Đếm tiền
  await add(50000,{src:'tm',cat:'out-0'});assert.deepEqual(await on(),[]);await save();assert.match(await bad(),/số dư Tiền mặt bạn nhập/);await ans('no');assert.match(await cnt(),/bạn nhập sẽ thành 1.950.000 đ/);assert(!(await cnt()).includes('lần trước'));await save();const a=(await last()).id;
  // cùng nguồn, cùng ngày: chọn sẵn, lưu được ngay, thấy số sẽ thành
  await p.tap('.add');await F('src').selectOption('tm');assert.deepEqual(await on(),['no']);assert(!/sẽ thành|vẫn là/.test(await cnt()));await F('amount').fill('20000');assert.match(await cnt(),/Đã chọn như lần trước. Số dư bạn nhập sẽ thành 1.930.000 đ/);await F('cat').selectOption('out-0');await shot('8-nho');await save();assert.equal(await p.locator('dialog').count(),0);assert.equal((await bal()).tm,1930000);const b=(await last()).id;
  // thu dùng chung câu trả lời; nguồn khác, ngày khác thì không
  await add(1000,{type:'Thu',src:'tm',cat:'in-0'});assert.deepEqual(await on(),['no']);assert.match(await cnt(),/đã cộng khoản này chưa[\s\S]*1.931.000 đ/);await F('src').selectOption('nh');assert.deepEqual(await on(),[]);await F('src').selectOption('tm');await F('date').fill(iso(-1));assert.match(await cnt(),/bạn nhập ngày \d\d\/\d\d(\/\d{4})? đã cộng khoản này chưa/);assert.deepEqual(await on(),[]);await close();
  // chuyển tiền: nhớ riêng từng nguồn
  await add(100000,{type:'Chuyển',src:'nh',dst:'tm'});assert.deepEqual(await on(),['no']);await save();assert.match(await bad(),/Vietcombank/);await ans('yes',0);assert.match(await cnt(),/Số dư bạn nhập vẫn là 20.000.000 đ/);await save();assert.deepEqual(await bal().then(x=>[x.tm,x.nh]),[2030000,2e7]);await add(1000,{type:'Chuyển',src:'nh',dst:'tm'});assert.deepEqual(await on(),['yes','no']);await close();
  // mở mà chưa nhập gì thì đóng không hỏi, dù có câu chọn sẵn
  await edit(a);await act('dup').tap();assert.deepEqual(await on(),['no']);await act('close').tap();assert.equal(await p.locator('dialog').count(),0);
  // sửa câu trả lời ở khoản cũ cũng là câu vừa trả lời; sửa ghi chú, số tiền thì không
  await edit(b);await F('amount').fill('30000');await save();await add(1000,{src:'tm'});assert.deepEqual(await on(),['no']);await close();
  await p.waitForTimeout(5);await edit(b);await ans('yes');await save();await add(1000,{src:'tm'});assert.deepEqual(await on(),['yes']);await close();
  // nhập lại số đếm, dù trùng số cũ: thôi chọn sẵn. Sửa số tiền khoản cũ sau đó không làm nhớ lại
  const v=(await bal()).tm;await dem(v);await add(1000,{src:'tm'});assert.deepEqual(await on(),[]);await close();await edit(a);await F('amount').fill('60000');await save();await add(1000,{src:'tm'});assert.deepEqual(await on(),[]);await ans('yes');await F('cat').selectOption('out-0');await save();await add(1000,{src:'tm'});assert.deepEqual(await on(),['yes']);await close();
  // định kỳ rơi vào ngày đã đếm: vẫn mở form
  await p.evaluate(async()=>{const {ACT}=await import('./js/core.js');ACT.recurring({})});await act('post').tap();assert.equal(await T().locator('h2').innerText(),'Ghi khoản định kỳ');assert.deepEqual(await on(),[],'cả lần đếm vừa nhập lại nên nguồn nào cũng hỏi lại');await ans('yes');await save();await act('close').tap();await add(1000,{src:'nh'});assert.deepEqual(await on(),['yes']);await close();
  // sang ngày khác: câu trả lời hôm qua không còn dùng
  await p.evaluate(async()=>{const {save}=await import('./js/core.js'),{all}=await import('./js/db.js');await save(all('txns').map(t=>['txns','put',{...t,counted:t.counted?.map(b=>({...b,at:b.at&&b.at-864e5}))}]).concat(all('counts').map(c=>['counts','put',{...c,at:0}])))});await add(1000,{src:'tm'});assert.deepEqual(await on(),[]);await ans('no');await F('cat').selectOption('out-0');await save();
  // 320px: câu chọn sẵn đang khuất thì bấm Lưu lần đầu đưa tới cho xem, lần sau mới lưu
  await p.setViewportSize({width:320,height:568});await p.emulateMedia({colorScheme:'dark'});await add(1000,{src:'tm'});await F('cat').selectOption('out-0');const n=(await db()).txns.length;await T().evaluate(d=>d.scrollTop=0);await save();assert.equal((await db()).txns.length,n);assert.match(await bad(),/Xem lại câu đã chọn sẵn/);
  assert(await T().locator('[data-cnt] .note').evaluate(e=>{const r=e.getBoundingClientRect(),d=e.closest('dialog');return r.top>=d.querySelector('.bar').getBoundingClientRect().bottom&&r.bottom<=d.querySelector('.gobar').getBoundingClientRect().top}));assert(await T().evaluate(d=>d.scrollWidth<=innerWidth));await shot('9-nho-320-toi');await save();assert.equal((await db()).txns.length,n+1);
  await add(1000,{src:'tm'});await F('cat').selectOption('out-0');await T().locator('[data-cnt]').scrollIntoViewIfNeeded();await T().locator('[data-cnt]').evaluate(e=>e.scrollIntoView({block:'center'}));await save();assert.equal((await db()).txns.length,n+2,'đã nhìn thấy thì lưu luôn');
  await c.close();
}
const only=process.env.ONLY;for(const [k,f] of Object.entries({pad,other,cu,anh,lock,counted,nho}))if(only?only===k:k!=='nho')await f().then(()=>console.log('đạt',k),e=>{console.error('HỎNG',k,e.message.slice(0,900),e.stack.match(/e2e-banphim.cjs:\d+:\d+/g));process.exitCode=1});
console.log('lỗi trang',errs,'ra ngoài',ext);if(errs.length||ext.length)process.exitCode=1;await br.close()})().catch(e=>{console.error(e);process.exit(1)});
