/* رسم ثابت: يحدّث المتغيّر فقط بدل هدم المحتوى وإعادة بنائه */
(function(){
"use strict";
var desc=Object.getOwnPropertyDescriptor(Element.prototype,"innerHTML");
if(!desc||!desc.set||window.__mfStable)return; window.__mfStable=1;
var bound=new WeakSet(), add=EventTarget.prototype.addEventListener;
EventTarget.prototype.addEventListener=function(){ if(this instanceof Element)bound.add(this); return add.apply(this,arguments); };
var FRESH={CANVAS:1,SCRIPT:1,IFRAME:1,VIDEO:1,AUDIO:1,STYLE:1,TEMPLATE:1,SELECT:1};
function reusable(a,b){
  return a.nodeType===b.nodeType && a.nodeName===b.nodeName &&
    (a.nodeType!==1 || (!bound.has(a) && !FRESH[a.nodeName] && !a.shadowRoot && a.id===b.id && a.getAttribute("type")===b.getAttribute("type")));
}
function same(a,b){
  return a.nodeType===b.nodeType&&a.nodeName===b.nodeName&&(a.nodeType!==1||(a.id===b.id&&(a.classList[0]||"")===(b.classList[0]||"")));
}
function patch(a,b){
  if(a.nodeType!==1){ if(a.nodeValue!==b.nodeValue)a.nodeValue=b.nodeValue; return; }
  var i,n;
  for(i=a.attributes.length-1;i>=0;i--){ n=a.attributes[i].name; if(!b.hasAttribute(n))a.removeAttribute(n); }
  for(i=0;i<b.attributes.length;i++){ n=b.attributes[i]; if(a.getAttribute(n.name)!==n.value)a.setAttribute(n.name,n.value); }
  children(a,b);
  if(a!==document.activeElement){
    if(a.nodeName==="INPUT"){ if(a.type==="checkbox"||a.type==="radio")a.checked=b.hasAttribute("checked"); else if(a.type!=="file")a.value=b.getAttribute("value")||""; }
    else if(a.nodeName==="TEXTAREA")a.value=b.textContent;
    else if(a.nodeName==="SELECT"){ var o=a.querySelector("option[selected]"); a.selectedIndex=o?o.index:0; }
  }
}
function children(a,b){
  var cur=a.firstChild, next=b.firstChild;
  while(next){
    var after=next.nextSibling;
    if(cur&&!same(cur,next)){
      /* إعادة المحاذاة عند وجود عناصر مضافة أو محذوفة */
      var p=cur.nextSibling,k=0; while(p&&k<12&&!same(p,next)){p=p.nextSibling;k++;}
      if(p&&same(p,next)){ while(cur!==p){ var g=cur.nextSibling; a.removeChild(cur); cur=g; } }
    }
    if(!cur)a.appendChild(next);
    else if(same(cur,next)&&reusable(cur,next)){ var c=cur.nextSibling; patch(cur,next); cur=c; }
    else{ var q=after,j=0; while(q&&j<12&&!same(cur,q)){q=q.nextSibling;j++;}
      if(q&&same(cur,q))a.insertBefore(next,cur); else{ var e=cur.nextSibling; a.replaceChild(next,cur); cur=e; } }
    next=after;
  }
  while(cur){ var d=cur.nextSibling; a.removeChild(cur); cur=d; }
}
Object.defineProperty(Element.prototype,"innerHTML",{configurable:true,enumerable:desc.enumerable,get:desc.get,set:function(html){
  if(!this.isConnected||!this.firstChild||FRESH[this.nodeName]){ desc.set.call(this,html); return; }
  var box=this.cloneNode(false); box=document.implementation.createHTMLDocument("").importNode(box,false);
  desc.set.call(box,html);
  var frag=document.createDocumentFragment(); while(box.firstChild)frag.appendChild(document.adoptNode(box.firstChild));
  var mo=new MutationObserver(function(){}); mo.observe(this,{subtree:true,childList:true,attributes:true,characterData:true});
  children(this,frag);
  var rec=mo.takeRecords(); mo.disconnect();
  /* إشعار المراقبين الذين يعتمدون على تغيّر العناصر */
  if(rec.length&&!rec.some(function(r){return r.type==="childList"})){ var m=document.createComment(""); this.appendChild(m); this.removeChild(m); }
}});
})();

/* حارس البيانات: يمنع رموز HTML داخل رمز السهم واسمه ومصدر التدفقات (مثلاً من ملف استعادة معبوث به) */
(function(){
"use strict";
function t(v){ return typeof v==="string"?v.replace(/[<>"'`]/g,""):v; }
function n(v){ return typeof v==="string"?v.replace(/[<>]/g,""):v; }
var FIX={
  wlt1:function(d){ var h=d&&d.egx&&d.egx.h; if(Array.isArray(h))h.forEach(function(r){ if(Array.isArray(r)){ r[0]=t(r[0]); r[1]=n(r[1]); r[3]=n(r[3]); } }); },
  basira_egx_state_v1:function(d){ if(!d)return; [d.holdings,d.tradeLog].forEach(function(l){ if(Array.isArray(l))l.forEach(function(x){ if(x){ x.sym=t(x.sym); x.name=n(x.name); x.sector=n(x.sector); } }); }); flows(d.flows); },
  u_flows_v1:flows, mf_egx_flows_v1:flows,
  mf_daily_ai_last_v1:function(d){ if(d)d.time=n(d.time); }
};
function flows(l){ if(Array.isArray(l))l.forEach(function(x){ if(x){ x.source=n(x.source); x.date=t(x.date); } }); }
function clean(k,raw){
  if(!FIX.hasOwnProperty(k)||typeof raw!=="string"||!/[<>"'`]/.test(raw))return raw;
  try{ var d=JSON.parse(raw), before=JSON.stringify(d); FIX[k](d); var after=JSON.stringify(d); return after===before?raw:after; }catch(_){ return raw; }
}
try{
  var set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){ return set.call(this,k,this===window.localStorage?clean(String(k),String(v)):v); };
  Object.keys(FIX).forEach(function(k){ var r=localStorage.getItem(k); if(r!==null){ var c=clean(k,r); if(c!==r)set.call(localStorage,k,c); } });
}catch(_){}
})();
