import test from 'node:test';
import assert from 'node:assert/strict';
import {rentalTool,route} from '../src/domain.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
const p={pickup:'2030-05-01T10:00:00Z',dropoff:'2030-05-03T10:00:00Z'};
const q={...p,locationId:'city-demo',offerId:'eco-basic',requestId:'example-1'};
const cases=[
 ['period accepts dates','period',p,true],
 ['period rejects reverse','period',{...p,dropoff:p.pickup},false],
 ['period rejects invalid date','period',{...p,pickup:'2030-02-30T10:00:00Z'},false],
 ['period rejects malformed timestamp','period',{...p,pickup:'tomorrow'},false],
 ['period rejects >30 days','period',{...p,dropoff:'2030-07-01T10:00:00Z'},false],
 ['known locality','locations',{...p,city:'Cidade Exemplo'},true],
 ['unknown locality returns empty','locations',{...p,city:'Unknown'},true],
 ['offers known location','offers',q,true],
 ['offers invalid location','offers',{...q,locationId:'fake'},false],
 ['checkout valid','checkout',q,true],
 ['checkout invalid offer','checkout',{...q,offerId:'bad'},false],
 ['pre-reservation asks confirmation','pre-reservation',q,false],
 ['pre-reservation confirmed','pre-reservation',{...q,confirmed:true},true],
 ['payment rejects missing confirmation','payment',{requestId:'example-1',reservationId:'demo-example-1'},false],
 ['payment rejects wrong reference','payment',{requestId:'example-1',reservationId:'demo-other',confirmed:true},false],
 ['payment is mock','payment',{requestId:'example-1',reservationId:'demo-example-1',confirmed:true},true],
 ['status valid','status',{requestId:'example-1',reservationId:'demo-example-1'},true],
 ['status wrong','status',{requestId:'example-1',reservationId:'demo-other'},false],
 ['unknown action','invalid',{},false],
 ['null input','status',null,false],
];
for(const [name,action,input,ok] of cases) test(name,()=>assert.equal(rentalTool(action,input).ok,ok));
test('quote calculated server side, ignores supplied price',()=>{
 assert.equal(rentalTool('checkout',{...q,amountCents:1}).quote.amountCents,24000);
});
test('no location fabricated',()=>assert.deepEqual(rentalTool('locations',{...p,city:'Unknown'}).locations,[]));
test('stable mock receipt',()=> {
 const a=rentalTool('pre-reservation',{...q,confirmed:true});const b=rentalTool('pre-reservation',{...q,confirmed:true});
 assert.deepEqual(a,b); assert.equal(a.reservationId,'demo-example-1');
});
test('mock payment never writes externally',()=>assert.equal(rentalTool('payment',{requestId:'example-1',reservationId:'demo-example-1',confirmed:true}).externalWrite,false));
test('router requires configured IDs',()=>assert.throws(()=>route({action:'period',input:p},{period:'REPLACE_PERIOD'}),/CONFIGURE/));
test('router rejects unknown route',()=>assert.throws(()=>route({action:'toString',input:p},{period:'fixture'}),/UNKNOWN/));
test('router validates input',()=>assert.throws(()=>route({action:'period',input:null},{period:'fixture'}),/INVALID_INPUT/));
test('router selects intended child',()=>assert.deepEqual(route({action:'period',input:p},{period:'fictional-id'}),{action:'period',workflowId:'fictional-id',input:p}));
const workflows=fs.readdirSync(new URL('../workflows/',import.meta.url)).filter(x=>x.endsWith('.json'));
test('exactly 9 disabled workflow exports, all core nodes, local connections',()=>{
 assert.equal(workflows.length,9);
 for(const filename of workflows){
  const file=JSON.parse(fs.readFileSync(new URL('../workflows/'+filename,import.meta.url)));
  assert.equal(file.active,false);
  const names=new Set(file.nodes.map(n=>n.name));
  for(const n of file.nodes){ assert.match(n.type,/^n8n-nodes-base\./);assert.ok(!Object.hasOwn(n,'credentials')); }
  for(const [from,connections] of Object.entries(file.connections)){
   assert.ok(names.has(from));for(const list of connections.main)for(const edge of list)assert.ok(names.has(edge.node));
  }
  assert.ok(!Object.hasOwn(file,'pinData'));
  assert.doesNotMatch(JSON.stringify(file),/https?:\/\//);
 }
});
test('seven generated tool Code nodes match pure reference function',()=>{
 const inputs={period:p,locations:{...p,city:'Cidade Exemplo'},offers:q,checkout:q,'pre-reservation':{...q,confirmed:true},payment:{requestId:'example-1',reservationId:'demo-example-1',confirmed:true},status:{requestId:'example-1',reservationId:'demo-example-1'}};
 for(const f of workflows.filter(f=>/^0[1-7]-/.test(f))){
  const action=f.slice(3,-5);
  const w=JSON.parse(fs.readFileSync(new URL('../workflows/'+f,import.meta.url)));
  const js=w.nodes.find(n=>n.type.endsWith('.code')).parameters.jsCode;
  const actual=vm.runInNewContext('(function(){'+js+'})()',{$input:{all:()=>[{json:{input:inputs[action]}}]}});
  assert.deepEqual(JSON.parse(JSON.stringify(actual[0].json)),rentalTool(action,inputs[action]));
 }
});
test('n8n QA Code node fixture passes standalone VM',()=>{
 const w=JSON.parse(fs.readFileSync(new URL('../workflows/09-qa.json',import.meta.url)));
 const js=w.nodes.find(n=>n.type.endsWith('.code')).parameters.jsCode;
 const rows=vm.runInNewContext('(function(){'+js+'})()',{});
 assert.equal(rows.length,6);
 assert.ok(rows.every(x=>x.json.pass));
});
