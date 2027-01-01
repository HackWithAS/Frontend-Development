'use strict';
// Exercises the real navigation handlers using a minimal synthetic DOM. This
// does not claim browser focus, accessibility-tree or layout verification.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','script.js'),'utf8');
function fixture(source){
 let ids=new Map(), document;
 class Element{
  constructor(id){this.id=id;this.listeners={};this.classes=new Set;this.attrs={};this.children=[];this.style={};this.dataset={};this.value='';this.classList={toggle:(s,v)=>v?this.classes.add(s):this.classes.delete(s),contains:s=>this.classes.has(s),add:s=>this.classes.add(s),remove:s=>this.classes.delete(s)}}
  addEventListener(e,fn){this.listeners[e]=fn}
  setAttribute(k,v){this.attrs[k]=v}
  removeAttribute(k){delete this.attrs[k]}
  focus(){document.activeElement=this}
  querySelectorAll(){return this.children}
  contains(e){return this===e||this.children.includes(e)}
  dispatch(e,arg={}){this.listeners[e]?.(arg)}
 }
 const get=id=>{if(!ids.has(id))ids.set(id,new Element(id));return ids.get(id)};
 document={getElementById:get,querySelectorAll:()=>[],listeners:{},activeElement:get('body'),addEventListener(e,fn){this.listeners[e]=fn}};
 const nav=get('navLinks'),button=get('hamburger'),section=get('menu'),link=new Element('menuLink');link.hash='#menu';nav.children=[link];
 let media={matches:true,listeners:{},addEventListener(e,fn){this.listeners[e]=fn}};
 const window={matchMedia:q=>q.includes('max-width')?media:{matches:true},addEventListener(){},scrollY:0};
 vm.runInNewContext(source,{document,window,clearTimeout,setTimeout});
 return {nav,button,section,link,document,media,resize(v){media.matches=v;media.listeners.change?.({matches:v})}};
}
const tests=[
 ['closed mobile inert',s=>{let f=fixture(s);assert.equal(f.nav.inert,true)}],
 ['open mobile interactive',s=>{let f=fixture(s);f.button.dispatch('click');assert.equal(f.nav.inert,false);assert.equal(f.button.attrs['aria-expanded'],'true')}],
 ['escape closes and returns focus',s=>{let f=fixture(s);f.button.dispatch('click');f.link.focus();f.document.listeners.keydown({key:'Escape'});assert.equal(f.nav.inert,true);assert.equal(f.document.activeElement,f.button)}],
 ['wide resize resets stale expansion',s=>{let f=fixture(s);f.button.dispatch('click');f.resize(false);assert.equal(f.button.attrs['aria-expanded'],'false');assert.equal(f.nav.inert,false)}],
 ['wide resize transfers focused hidden toggle to a visible nav link',s=>{let f=fixture(s);f.button.focus();f.resize(false);assert.equal(f.document.activeElement,f.link);assert.equal(f.nav.inert,false)}],
 ['wide resize keeps an already focused nav link',s=>{let f=fixture(s);f.button.dispatch('click');f.link.focus();f.resize(false);assert.equal(f.document.activeElement,f.link)}],
 ['wide resize does not take focus from a different control',s=>{let f=fixture(s);f.section.focus();f.resize(false);assert.equal(f.document.activeElement,f.section)}],
 ['narrow resize returns focus to toggle',s=>{let f=fixture(s);f.resize(false);f.link.focus();f.resize(true);assert.equal(f.document.activeElement,f.button);assert.equal(f.nav.inert,true)}],
 ['link activation moves focus to target',s=>{let f=fixture(s);f.button.dispatch('click');f.link.focus();f.link.dispatch('click');assert.equal(f.document.activeElement,f.section);assert.equal(f.nav.inert,true)}]
];
let n=0;
for(const [name,f] of tests){try{f(source);n++;console.log('PASS',name)}catch(e){console.log('FAIL',name,e.message)}}
console.log(n+'/'+tests.length+' synthetic navigation logic cases passed');
assert.equal(n,tests.length);

// Scroll-location highlighting follows the real section order, including
// the unlinked services section, and exposes the current location to AT.
function sectionFixture(initial=0){
 const sections=[['home',0,700],['about',700,500],['menu',1200,900],['gallery',2100,500],['contact',3100,400]];
 const events={},window={scrollY:initial,innerHeight:500,addEventListener:(kind,fn)=>{events[kind]=fn}};
 const links=sections.map(([id])=>({hash:'#'+id,attrs:{},style:{},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]}}));
 const navLinks={querySelectorAll:()=>links};
 const navbar={getBoundingClientRect:()=>({height:80,bottom:80})};
 const document={documentElement:{scrollHeight:3650},querySelectorAll:()=>sections.map(([id,offsetTop,offsetHeight])=>({id,offsetTop,offsetHeight,getAttribute:()=>id,getBoundingClientRect:()=>({top:offsetTop-window.scrollY})})),querySelector:selector=>links.find(l=>selector.includes(l.hash+'"'))};
 vm.runInNewContext(source.slice(source.indexOf('const sections =')), {window,document,navbar,navLinks});
 const current=()=>links.filter(l=>l.attrs['aria-current']==='location').map(l=>l.hash);
 return {current,links,move(y,event='scroll'){window.scrollY=y;events[event]?.()},resize(h,y){window.innerHeight=h;window.scrollY=y;events.resize?.()}};
}
const currentCases=[
 ['initial home is announced',()=>assert.deepEqual(sectionFixture().current(),['#home'])],
 ['initial restored position is recognized',()=>assert.deepEqual(sectionFixture(1410).current(),['#menu'])],
 ['unlinked services gap preserves most recent nav location',()=>{const f=sectionFixture();f.move(2750);assert.deepEqual(f.current(),['#gallery']);f.move(3060);assert.deepEqual(f.current(),['#contact'])}],
 ['bottom selects contact even when it cannot reach the sticky header',()=>{const f=sectionFixture();f.resize(900,2750);assert.deepEqual(f.current(),['#contact'])}],
 ['back/forward restoration and hash updates clear old indicators',()=>{const f=sectionFixture();f.move(1300,'pageshow');assert.deepEqual(f.current(),['#menu']);f.move(700,'hashchange');assert.deepEqual(f.current(),['#about']);f.move(0);assert.deepEqual(f.current(),['#home']);assert.equal(f.links.filter(l=>l.attrs['aria-current']).length,1)}],
];
let passed=0;
for(const [name,fn] of currentCases){try{fn();passed++;console.log('PASS',name)}catch(e){console.log('FAIL',name,e.message)}}
console.log(passed+'/'+currentCases.length+' current-section cases passed');
assert.equal(passed,currentCases.length);
