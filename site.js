/* Ouyang Lab — content comes from data/*.json, editable via Pages CMS. */
async function loadContent(){
  const keys=['settings','people','research','publications','news','media','gallery','resources'];
  if(window.ESI_PREVIEW_DATA)return window.ESI_PREVIEW_DATA;
  const pairs=await Promise.all(keys.map(async key=>{const r=await fetch('data/'+key+'.json',{cache:'no-cache'});if(!r.ok)throw new Error('Unable to load '+key);return [key,await r.json()]}));
  return Object.fromEntries(pairs);
}
function safeUrl(value){try{const u=new URL(value,document.baseURI);return ['https:','http:','mailto:','file:'].includes(u.protocol)?value:'';}catch{return '';}}
function renderRich(target,value){
  const t=document.createElement('template');t.innerHTML=value||'';
  const allowed=new Set(['P','BR','STRONG','B','EM','I','U','H2','H3','H4','H5','H6','UL','OL','LI','A','IMG','FIGURE','FIGCAPTION','SUB','SUP','BLOCKQUOTE','TABLE','THEAD','TBODY','TR','TH','TD','HR','DIV','SPAN']);
  for(const node of [...t.content.querySelectorAll('*')]){
    if(!allowed.has(node.tagName)){if(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','FORM'].includes(node.tagName))node.remove();else node.replaceWith(...node.childNodes);continue;}
    for(const a of [...node.attributes]){if(!['href','src','alt','title','colspan','rowspan'].includes(a.name)||(['href','src'].includes(a.name)&&!safeUrl(a.value)))node.removeAttribute(a.name);}
    if(node.tagName==='IMG'){node.loading='lazy';node.addEventListener('error',()=>node.remove(),{once:true});}
  }
  target.replaceChildren(t.content);
}
async function start(){
const data=await loadContent(), cfg=data.settings;
const lab={...cfg};for(const key of ['people','research','publications','news','media','gallery','resources'])lab[key]=data[key].entries||[];
lab.publications=lab.publications.map(p=>[p.year,p.title,p.authors||'',p.journal||'',p.url||'']);
for(const x of document.querySelectorAll('[data-setting]'))if(cfg[x.dataset.setting]!=null)x.textContent=cfg[x.dataset.setting];
for(const x of document.querySelectorAll('[data-rich]'))renderRich(x,cfg[x.dataset.rich]);
for(const x of document.querySelectorAll('[data-href]')){const url=safeUrl(cfg[x.dataset.href]);if(url)x.href=url;else x.hidden=true;}
const hero=document.querySelector('.hero h1');hero.replaceChildren(document.createTextNode(cfg.headline+' '));const em=document.createElement('em');em.textContent=cfg.headlineEmphasis;hero.append(em);
const affiliation=document.querySelector('.affiliation');affiliation.replaceChildren(document.createTextNode(cfg.affiliation+' '));const timing=document.createElement('span');timing.textContent=cfg.affiliationTiming;affiliation.append(timing);

const byId = id => document.getElementById(id);
function el(tag, cls, text){const e=document.createElement(tag); if(cls)e.className=cls;if(text)e.textContent=text;return e;}
function link(url,label){const a=el('a','',label+' ↗');a.href=safeUrl(url)||'#';return a;}
function photo(src,alt,cls){const img=el('img',cls);img.src=src;img.alt=alt||'';img.loading='lazy';return img;}
// The player stays visible even before any photos are uploaded.
const galleryEntries=(lab.gallery||[]).filter(g=>g.image||g.caption);
const slides=galleryEntries.length?galleryEntries:[{image:'',caption:'Fieldwork photographs'}];
function photoSlot(g,i,kind,onLoad){
  const slot=el('div','photo-slot '+kind);
  const placeholder=el('div','photo-placeholder');
  const icon=el('span','photo-icon');icon.setAttribute('aria-hidden','true');
  icon.innerHTML='<svg viewBox="0 0 64 48" width="64" height="48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="60" height="44" rx="5"/><circle cx="45" cy="14" r="5"/><path d="M3 39l17-17 13 13 8-8 20 15"/></svg>';
  placeholder.append(icon,el('strong','','Field photo '+String(i+1).padStart(2,'0')),el('span','placeholder-sub','Photo coming soon'));
  slot.append(placeholder);
  if(g.image){const img=el('img',kind==='slide-slot'?'carousel-image':'gallery-image');img.alt=g.alt||g.caption||'Lab fieldwork';img.loading=kind==='slide-slot'?'eager':'lazy';img.hidden=true;
    img.addEventListener('load',()=>{placeholder.hidden=true;img.hidden=false;if(onLoad)onLoad();},{once:true});
    img.addEventListener('error',()=>{img.remove();},{once:true});slot.append(img);img.src=g.image;
  }
  return slot;
}
function setupCarousel(){
  const carousel=byId('hero-carousel');
  const frame=el('div','carousel-frame');
  const caption=el('div','carousel-caption');caption.append(el('span','carousel-label','FIELD NOTES / LIFE IN THE LAB'),el('span','carousel-title',''));
  frame.append(caption);carousel.append(frame);
  const status=el('span','carousel-status');status.setAttribute('aria-live','polite');
  const controls=el('div','carousel-controls');const dots=el('div','carousel-dots');
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let index=0,timer=null,playing=!motion.matches,hovered=false,focused=false;
  const interval=Math.max(2500,Number(lab.slideInterval)||6000);
  const button=(cls,text,label)=>{const b=el('button',cls,text);b.type='button';b.setAttribute('aria-label',label);return b};
  const prev=button('carousel-button','‹','Previous photo');const next=button('carousel-button','›','Next photo');
  const toggle=button('carousel-button carousel-toggle','Pause','Pause slideshow');
  const title=caption.querySelector('.carousel-title');
  const slots=slides.map((g,i)=>photoSlot(g,i,'slide-slot',()=>{if(index===i)title.textContent=g.caption||'Ouyang Lab';}));
  slots.forEach((slot,i)=>{slot.hidden=i!==0;frame.insertBefore(slot,caption);});
  function update(){
    slots.forEach((slot,i)=>slot.hidden=i!==index);
    const img=slots[index].querySelector('img');title.textContent=img&&!img.hidden?(slides[index].caption||'Ouyang Lab'):'Fieldwork & research in pictures';
    status.textContent=(index+1)+' / '+slides.length;
    dots.querySelectorAll('button').forEach((d,i)=>{if(i===index)d.setAttribute('aria-current','true');else d.removeAttribute('aria-current')});
  }
  function stop(){clearInterval(timer);timer=null;}
  function sync(){stop();toggle.textContent=playing?'Pause':'Play';toggle.setAttribute('aria-label',playing?'Pause slideshow':'Play slideshow');status.setAttribute('aria-live',playing?'off':'polite');if(playing&&!hovered&&!focused&&!document.hidden&&slides.length>1)timer=setInterval(()=>go(index+1,false),interval);}
  function go(i,manual=true){index=(i+slides.length)%slides.length;update();if(manual)sync();}
  slides.forEach((g,i)=>{const d=button('carousel-dot','','Show photo '+(i+1));d.addEventListener('click',()=>go(i));dots.append(d)});
  prev.addEventListener('click',()=>go(index-1));next.addEventListener('click',()=>go(index+1));toggle.addEventListener('click',()=>{playing=!playing;sync()});
  if(slides.length<2){prev.disabled=true;next.disabled=true;toggle.disabled=true;playing=false;}
  controls.append(prev,next,dots,status,toggle);carousel.append(controls);
  carousel.addEventListener('mouseenter',()=>{hovered=true;sync()});carousel.addEventListener('mouseleave',()=>{hovered=false;sync()});
  carousel.addEventListener('focusin',()=>{focused=true;sync()});carousel.addEventListener('focusout',e=>{if(!carousel.contains(e.relatedTarget)){focused=false;sync()}});
  carousel.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();go(index+(e.key==='ArrowLeft'?-1:1))}});
  document.addEventListener('visibilitychange',sync);motion.addEventListener('change',e=>{if(e.matches)playing=false;sync()});
  update();document.querySelector('.hero-art').hidden=true;carousel.hidden=false;sync();
  slides.forEach((g,i)=>{const f=el('figure','gallery-card');const cap=el('figcaption','','Field photo '+String(i+1).padStart(2,'0'));f.append(photoSlot(g,i,'gallery-slot',()=>{cap.textContent=g.caption||'Lab fieldwork';}),cap);byId('gallery-cards').append(f);});
}
setupCarousel();
for(const r of lab.research){const card=el('article','card');if(r.image){const img=photo(r.image,r.imageAlt,'card-image');img.addEventListener('error',()=>img.remove(),{once:true});card.append(img);}card.append(el('span','num',r.label),el('h3','',r.title),el('p','',r.description));if(r.link)card.append(link(r.link,r.linkText||'Learn more'));byId('research-cards').append(card);}
const groups = new Map();
for(const person of lab.people){const group=person.group||'Lab members';if(!groups.has(group))groups.set(group,[]);groups.get(group).push(person);}
for(const [group,members] of groups){const section=el('div','team-group');const pi=group==='Principal investigator';if(!pi)section.append(el('h3','',group));const grid=el('div',pi?'':'team-grid');for(const p of members){const card=el('article','team-card'+(pi?' pi':''));const initials=(p.name||'Lab member').trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('');const avatar=el('div','avatar',initials);avatar.setAttribute('aria-hidden','true');card.append(avatar);if(p.image){const img=photo(p.image,p.name,'avatar');img.addEventListener('load',()=>avatar.replaceWith(img),{once:true});img.addEventListener('error',()=>img.remove(),{once:true});}const body=el('div','bio');body.append(el('h3','',p.name),el('p','role',p.role),el('p','',p.bio));if(p.link)body.append(link(p.link,p.linkText||'Profile'));if(p.links){const links=el('div','profile-links');for(const l of p.links)links.append(link(l.url,l.text));body.append(links);}if(p.email){const a=el('a','profile-email',p.email);a.href='mailto:'+p.email;body.append(a);}card.append(body);grid.append(card);}section.append(grid);byId('people-list').append(section);}
for(const n of lab.news){const a=el('article');a.append(el('span','',n.date),el('h3','',n.title),el('p','',n.description));if(n.link)a.append(link(n.link,n.linkText||'Read more'));byId('news-cards').append(a);}
if(lab.email){const a=el('a','',lab.email);a.href='mailto:'+lab.email;byId('email').append(a);byId('email').hidden=false;}

const publications = lab.publications;
const search=document.querySelector('#search'), filter=document.querySelector('#filter'), pubs=document.querySelector('#pubs');
for(const year of [...new Set(publications.map(p=>p[0]))].sort((a,b)=>b-a)){const opt=document.createElement('option');opt.value=year;opt.textContent=year;filter.append(opt)}
function render(){const q=search.value.toLowerCase().trim();pubs.replaceChildren();const results=publications.slice().sort((a,b)=>b[0]-a[0]).filter(p=>(!filter.value||String(p[0])===filter.value)&&p.join(' ').toLowerCase().includes(q));for(const [year,title,authors,journal,url] of results){const row=document.createElement('article');row.className='pub';const y=document.createElement('span');y.className='year';y.textContent=year;const body=document.createElement('div');const t=document.createElement('strong');t.textContent=title;const a=document.createElement('small');a.textContent=[authors,journal].filter(Boolean).join(' · ');body.append(t);if(a.textContent)body.append(a);const link=document.createElement('a');link.href=safeUrl(url)||'#';link.textContent='Read paper ↗';link.setAttribute('aria-label','Read '+title);row.append(y,body);if(url)row.append(link);else row.append(el('span','note',''));pubs.append(row)}document.querySelector('#count').textContent=results.length+' of '+publications.length+' publications';}
search.addEventListener('input',render);filter.addEventListener('change',render);render();const menu=document.querySelector('.menu'),nav=document.querySelector('nav');menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',open)});nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('open');menu.setAttribute('aria-expanded','false')}));

for(const m of lab.media||[]){const a=el('article');a.append(el('span','',m.source),el('h3','',m.title),link(m.url,'Read coverage'));byId('media-cards').append(a);}

for(const r of lab.resources){const card=el('article','card');card.append(el('span','num',r.label),el('h3','',r.title),el('p','',r.description));if(r.link)card.append(link(r.link,r.linkText||'Learn more'));byId('resource-cards').append(card);}
}
start().catch(error=>{console.error(error);const message=document.createElement('p');message.className='wrap note';message.setAttribute('role','alert');message.textContent='Website content could not be loaded. Please reload or check that the data folder is deployed.';document.querySelector('main').prepend(message);});
