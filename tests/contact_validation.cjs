'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../script.js'), 'utf8');
// Execute the exact contact logic, never initialize or contact EmailJS.
const contact = source.slice(source.indexOf('const form      ='), source.indexOf('const revealEls'));
function mount() {
  const elements = {}, calls = [], listeners = new Map(), timers = new Map();
  let timerId = 0;
  function node(id) {
    if (!elements[id]) {
      const attrs = new Map(), classes = new Set(), handlers = new Map();
      elements[id] = {value:'',textContent:'',disabled:false,className:'',
        classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x)},
        setAttribute:(key,value)=>attrs.set(key,value),
        getAttribute:key=>attrs.get(key)??null,removeAttribute:key=>attrs.delete(key),
        focus:()=>calls.push(['focus',id]),addEventListener:(type,fn)=>handlers.set(type,fn),
        fire: type=>handlers.get(type)?.({target:elements[id]}),
      };
    }
    return elements[id];
  }
  const form=node('contactForm');
  form.addEventListener=(type,fn)=>listeners.set(type,fn);
  form.reset=()=>{for(const id of ['name','email','message'])node(id).value='';listeners.get('reset')?.({target:form});};
  const context={document:{getElementById:node},contactServiceReady:true,
    EMAILJS_SERVICE_ID:'synthetic',EMAILJS_TEMPLATE_ID:'synthetic',
    window:{emailjs:{send:async(...args)=>{calls.push(['send',args[2]]);}}},
    setTimeout:(fn,ms)=>{ const id=++timerId; timers.set(id,{fn,ms}); return id; },
    clearTimeout:id=>timers.delete(id)};
  vm.runInNewContext(contact,context);
  return {node, calls, submit:()=>listeners.get('submit')({preventDefault(){}}), reset:form.reset,context,timers,fireTimer(ms){
    const match=[...timers].find(([,timer])=>timer.ms===ms);
    assert.ok(match, 'expected timer '+ms); timers.delete(match[0]);match[1].fn();
  }};
}
function fill(m, overrides={}) {
  for(const [id,value] of Object.entries({name:'Sample',email:'person@example.test',message:'Synthetic enquiry',...overrides})) m.node(id).value=value;
}
test('excessively long fields are rejected without handing text to the mail service',async()=>{
  const m=mount();
  for (const [id,value] of [['name','x'.repeat(101)],['email','a'.repeat(250)+'@example.test'],['message','x'.repeat(2001)]]) {
    fill(m,{[id]:value}); await m.submit();
    assert.equal(m.node(id).getAttribute('aria-invalid'),'true');
    assert.equal(m.calls.at(-1)[1],id);
    assert.equal(m.calls.filter(c=>c[0]==='send').length,0);
  }
});
test('editing an invalid field updates its own error and clears corrected state', async()=>{
  const m=mount(); await m.submit();
  assert.equal(m.node('name').getAttribute('aria-invalid'),'true');
  m.node('name').value='Sample';m.node('name').fire('input');
  assert.equal(m.node('name').getAttribute('aria-invalid'),null);
  assert.equal(m.node('nameErr').textContent,'');
  assert.equal(m.node('email').getAttribute('aria-invalid'),'true');
  m.node('email').value='not-email';m.node('email').fire('input');
  assert.match(m.node('emailErr').textContent,/valid email/);
  m.reset();
  for(const id of ['name','email','message'])assert.equal(m.node(id).getAttribute('aria-invalid'),null);
});
test('valid enquiry is handed off once and a failed request preserves the entry',async()=>{
  const m=mount();fill(m);
  m.context.window.emailjs.send=async()=>{m.calls.push(['send']);throw Error('synthetic uncertain response')};
  await m.submit();
  assert.equal(m.calls.filter(c=>c[0]==='send').length,1);
  assert.equal(m.node('message').value,'Synthetic enquiry');
  assert.match(m.node('formMsg').textContent,/could not confirm/i);
  assert.equal(m.node('submitBtn').disabled,false);
});

test('an unresolved provider response releases the form with unconfirmed delivery without sending again',async()=>{
  const m=mount();fill(m);
  let resolve;
  m.context.window.emailjs.send=()=>{m.calls.push(['send']);return new Promise(r=>{resolve=r;});};
  const pending=m.submit();
  assert.equal(m.node('submitBtn').disabled,true);
  await m.submit();
  assert.equal(m.calls.filter(c=>c[0]==='send').length,1);
  m.node('message').value='New draft';
  m.fireTimer(30000);
  await pending;
  assert.equal(m.node('submitBtn').disabled,false);
  const feedback=m.node('formMsg').textContent;
  assert.match(feedback,/could not confirm/i);
  assert.match(feedback,/newer draft/i);
  assert.match(feedback,/may still be delivered/i);
  assert.equal(m.node('message').value,'New draft');
  resolve(); await Promise.resolve(); await Promise.resolve();
  assert.equal(m.node('formMsg').textContent,feedback);
  assert.equal(m.node('message').value,'New draft');
  assert.equal(m.calls.filter(c=>c[0]==='send').length,1);
});
test('a rejected response never claims that a cleared form still contains submitted text',async()=>{
  const m=mount();fill(m);
  let reject;
  m.context.window.emailjs.send=()=>new Promise((_,r)=>{reject=r;});
  const pending=m.submit();m.reset();
  reject(Error('synthetic failure'));await pending;
  assert.match(m.node('formMsg').textContent,/cleared/i);
  assert.doesNotMatch(m.node('formMsg').textContent,/still in the form/i);
  assert.equal(m.node('message').value,'');
  assert.equal(m.node('submitBtn').disabled,false);
});
test('a cleared form is described accurately when the original request succeeds',async()=>{
  const m=mount();fill(m);
  let resolve;
  m.context.window.emailjs.send=()=>new Promise(r=>{resolve=r;});
  const pending=m.submit();m.reset();resolve();await pending;
  assert.match(m.node('formMsg').textContent,/sent/i);
  assert.match(m.node('formMsg').textContent,/cleared/i);
  assert.doesNotMatch(m.node('formMsg').textContent,/newer draft/i);
  assert.equal(m.node('message').value,'');
  assert.equal(m.node('submitBtn').disabled,false);
});
test('prompt success cancels the pending deadline and retains only success feedback timer',async()=>{
  const m=mount();fill(m);await m.submit();
  assert.match(m.node('formMsg').textContent,/sent/i);
  assert.equal(m.node('message').value,'');
  assert.equal(m.node('submitBtn').disabled,false);
  assert.deepEqual([...m.timers.values()].map(t=>t.ms),[5000]);
});
test('late rejection from expired attempt cannot alter a later successful submission',async()=>{
  const m=mount();fill(m);
  let rejectOld, resolveNew;
  let count=0;
  m.context.window.emailjs.send=()=>new Promise((resolve,reject)=>{
    if (++count===1) rejectOld=reject;
    else resolveNew=resolve;
  });
  const old=m.submit();
  m.fireTimer(30000);await old;
  fill(m,{message:'Second synthetic message'});
  const newer=m.submit();
  assert.equal(m.node('submitBtn').disabled,true);
  assert.equal(count,2);
  rejectOld(Error('late synthetic rejection'));
  await Promise.resolve();await Promise.resolve();
  assert.equal(m.node('submitBtn').disabled,true);
  assert.equal(m.node('message').value,'Second synthetic message');
  resolveNew();await newer;
  assert.match(m.node('formMsg').textContent,/sent/i);
  assert.equal(m.node('message').value,'');
  assert.equal(count,2);
});

test('a recreated identical draft belongs to the newer editor revision', async()=>{
  const m=mount();fill(m);
  let resolve;
  m.context.window.emailjs.send=()=>new Promise(r=>{resolve=r;});
  const pending=m.submit();
  m.reset();fill(m);
  for(const id of ['name','email','message'])m.node(id).fire('input');
  resolve();await pending;
  assert.equal(m.node('message').value,'Synthetic enquiry','older receipt must not clear recreated draft');
  assert.match(m.node('formMsg').textContent,/newer draft/i);
});
test('edit then undo during a pending attempt does not claim ownership of the new draft', async()=>{
  const m=mount();fill(m);
  m.context.window.emailjs.send=()=>new Promise(()=>{});
  const pending=m.submit();
  m.node('message').value='Changed';m.node('message').fire('input');
  m.node('message').value='Synthetic enquiry';m.node('message').fire('input');
  m.fireTimer(30000);await pending;
  assert.equal(m.node('message').value,'Synthetic enquiry');
  assert.match(m.node('formMsg').textContent,/may still be delivered/i);
  assert.match(m.node('formMsg').textContent,/newer draft/i);
});
