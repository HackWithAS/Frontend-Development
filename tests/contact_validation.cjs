'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../script.js'), 'utf8');
// Execute the exact contact logic, never initialize or contact EmailJS.
const contact = source.slice(source.indexOf('const form      ='), source.indexOf('const revealEls'));
function mount() {
  const elements = {}, calls = [], listeners = new Map();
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
    setTimeout:()=>1, clearTimeout:()=>{}};
  vm.runInNewContext(contact,context);
  return {node, calls, submit:()=>listeners.get('submit')({preventDefault(){}}), reset:form.reset,context};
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
