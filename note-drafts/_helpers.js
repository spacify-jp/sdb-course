window.__run=async(RAW,{clear=false}={})=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));
for(let k=0;k<30&&!document.querySelector('.ProseMirror');k++)await wait(500);
const B=await fetch(RAW+"bundle.json",{cache:"no-store"}).then(r=>r.json());
const ta=document.querySelector('textarea');
Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta,B.title);ta.dispatchEvent(new Event('input',{bubbles:true}));
const ed=document.querySelector('.ProseMirror');
const paste=dt=>ed.dispatchEvent(new ClipboardEvent("paste",{clipboardData:dt,bubbles:true,cancelable:true}));
const html=B.parts.map(p=>p.html?p.html:`<p>〔IMG:${p.img}〕</p>`).join('');
ed.focus();let s=getSelection();s.selectAllChildren(ed);s.collapseToStart();
let dt=new DataTransfer();dt.setData("text/html",html);dt.setData("text/plain","x");paste(dt);await wait(1200);
let ok=0;
for(const p of B.parts){if(!p.img)continue;
 const para=[...ed.querySelectorAll('p')].find(e=>e.textContent.trim()===`〔IMG:${p.img}〕`);if(!para)continue;
 const b=await fetch(RAW+p.img).then(r=>r.blob());
 s=getSelection();s.removeAllRanges();const r=document.createRange();r.selectNodeContents(para);s.addRange(r);ed.focus();await wait(150);
 const n0=ed.querySelectorAll("img").length;dt=new DataTransfer();dt.items.add(new File([b],p.img,{type:"image/png"}));paste(dt);
 for(let k=0;k<40&&ed.querySelectorAll("img").length<=n0;k++)await wait(500);await wait(600);if(ed.querySelectorAll("img").length>n0)ok++;}
window.__thumbUrl=RAW+B.thumb;
if(!window.__origClick)window.__origClick=HTMLInputElement.prototype.click;
HTMLInputElement.prototype.click=function(){if(this.type==='file'){const inp=this;fetch(window.__thumbUrl).then(r=>r.blob()).then(b=>{const d=new DataTransfer();d.items.add(new File([b],'thumbnail.png',{type:'image/png'}));inp.files=d.files;inp.dispatchEvent(new Event('change',{bubbles:true}));});return;}return window.__origClick.call(this);};
return JSON.stringify({imgs:ok,need:B.parts.filter(p=>p.img).length,url:location.href});};
window.__mk=()=>{const ed=document.querySelector('.ProseMirror');const p=[...ed.querySelectorAll('p')].find(e=>/〔IMG:/.test(e.textContent));if(!p)return 'none';ed.focus();const s=getSelection();s.removeAllRanges();const r=document.createRange();r.selectNodeContents(p);s.addRange(r);return 'sel'};
window.__head=async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));const clickText=(t)=>{const e=[...document.querySelectorAll('button,div,span,a')].filter(e=>e.textContent.trim()===t);const x=e[e.length-1];if(x){x.click();return 1}return 0};
const a=document.querySelector('[aria-label="画像を追加"]')||[...document.querySelectorAll('img,button')].find(e=>(e.getAttribute('alt')||e.getAttribute('aria-label'))==='画像を追加');if(!a)return 'nobtn';(a.closest('button')||a).click();await wait(800);
const up=[...document.querySelectorAll('div,button')].filter(e=>e.textContent.trim().startsWith('画像をアップロード'));if(!up.length)return 'nomenu';up[up.length-1].click();
for(let k=0;k<20;k++){await wait(500);const sv=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='保存');if(sv){await wait(800);sv.click();await wait(2500);return 'ok'}}return 'nocrop'};
window.__save=async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='下書き保存');b.click();for(let k=0;k<12;k++){await wait(500);if(document.body.innerText.includes('下書きを保存しました'))return 'saved'}return 'unknown'};
'helpers'
