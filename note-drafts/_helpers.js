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
window.__B=B;window.__RAW=RAW;
window.__thumbUrl=RAW+B.thumb;
if(!window.__origClick)window.__origClick=HTMLInputElement.prototype.click;
HTMLInputElement.prototype.click=function(){if(this.type==='file'){const inp=this;fetch(window.__thumbUrl).then(r=>r.blob()).then(b=>{const d=new DataTransfer();d.items.add(new File([b],'thumbnail.png',{type:'image/png'}));inp.files=d.files;inp.dispatchEvent(new Event('change',{bubbles:true}));});return;}return window.__origClick.call(this);};
return JSON.stringify({need:B.parts.filter(p=>p.img).length,url:location.href});};
window.__mk=()=>{const ed=document.querySelector('.ProseMirror');const p=[...ed.querySelectorAll('p')].find(e=>/〔IMG:/.test(e.textContent));if(!p)return 'none';ed.focus();const s=getSelection();s.removeAllRanges();const r=document.createRange();r.selectNodeContents(p);s.addRange(r);return 'sel'};
window.__head=async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));const clickText=(t)=>{const e=[...document.querySelectorAll('button,div,span,a')].filter(e=>e.textContent.trim()===t);const x=e[e.length-1];if(x){x.click();return 1}return 0};
const a=document.querySelector('[aria-label="画像を追加"]')||[...document.querySelectorAll('img,button')].find(e=>(e.getAttribute('alt')||e.getAttribute('aria-label'))==='画像を追加');if(!a)return 'nobtn';(a.closest('button')||a).click();await wait(800);
const up=[...document.querySelectorAll('div,button')].filter(e=>e.textContent.trim().startsWith('画像をアップロード'));if(!up.length)return 'nomenu';up[up.length-1].click();
for(let k=0;k<20;k++){await wait(500);const sv=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='保存');if(sv){await wait(800);sv.click();await wait(2500);return 'ok'}}return 'nocrop'};
window.__save=async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='下書き保存');b.click();for(let k=0;k<12;k++){await wait(500);if(document.body.innerText.includes('下書きを保存しました'))return 'saved'}return 'unknown'};
'helpers'

window.__img=async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));const ed=document.querySelector('.ProseMirror');
const sel=getSelection();let n=sel.anchorNode;while(n&&n.nodeName!=='P')n=n.parentNode;const name=n&&n.dataset?n.getAttribute('data-img'):null;
const name2=window.__cur;if(!name2)return 'nocur';
const b=await fetch(window.__RAW+name2).then(r=>r.blob());const n0=ed.querySelectorAll('img').length;
const dt=new DataTransfer();dt.items.add(new File([b],name2,{type:'image/png'}));ed.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));
for(let k=0;k<40&&ed.querySelectorAll('img').length<=n0;k++)await wait(500);await wait(500);window.__cur=null;return ed.querySelectorAll('img').length>n0?'img':'fail'};
window.__mk=()=>{const ed=document.querySelector('.ProseMirror');const p=[...ed.querySelectorAll('p')].find(e=>/〔IMG:/.test(e.textContent));if(!p)return 'none';window.__cur=p.textContent.trim().slice(5,-1);ed.focus();const s=getSelection();s.removeAllRanges();const r=document.createRange();r.selectNodeContents(p);s.addRange(r);return 'sel'};
window.__selAll=()=>{const ed=document.querySelector('.ProseMirror');ed.focus();const s=getSelection();s.removeAllRanges();const r=document.createRange();r.setStart(ed.firstChild,0);r.setEnd(ed.lastChild,ed.lastChild.childNodes.length);s.addRange(r);return 1};
window.__stat=()=>{const ed=document.querySelector('.ProseMirror');return [...ed.querySelectorAll('p')].filter(e=>/〔IMG:/.test(e.textContent)).length+' left, '+ed.querySelectorAll('img').length+' imgs, empty P '+[...ed.querySelectorAll('p')].filter(e=>!e.textContent.trim()&&!e.querySelector('img')).length};
window.__bs=()=>{const ed=document.querySelector('.ProseMirror');ed.dispatchEvent(new KeyboardEvent('keydown',{key:'Backspace',code:'Backspace',keyCode:8,which:8,bubbles:true,cancelable:true}))};
window.__imgs=async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));const ed=document.querySelector('.ProseMirror');const log=[];
for(let i=0;i<30;i++){if(__mk()==='none')break;await wait(150);
 const p=[...ed.querySelectorAll('p')].find(e=>/〔IMG:/.test(e.textContent));const prev=p.previousElementSibling;
 __bs();await wait(150);if(prev&&prev.tagName!=='FIGURE'){__bs();await wait(150);}
 log.push(await __img());}
return log};
window.__all=async(RAW,{clear=false}={})=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));
for(let k=0;k<30&&!document.querySelector('.ProseMirror');k++)await wait(500);await wait(800);
if(clear){__selAll();await wait(200);__bs();await wait(400);}
const r1=await __run(RAW);const log=await __imgs();const st=__stat();const h=await __head();const sv=await __save();
return JSON.stringify({r1,log:log.join(','),st,h,sv,url:location.href,title:document.querySelector('textarea').value.slice(0,30)})};
