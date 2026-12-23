import fs from 'node:fs';
import path from 'node:path';
import { rentalTool, route } from '../src/domain.mjs';
const dir = new URL('../workflows/',import.meta.url);
fs.mkdirSync(dir,{recursive:true});
const actions=['period','locations','offers','checkout','pre-reservation','payment','status'];
const node=(name,type,parameters,position,typeVersion=1)=>({
  parameters,id:name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),name,type:'n8n-nodes-base.'+type,typeVersion,position
});
const code=(name,js,position)=>node(name,'code',{jsCode:js},position,2);
const link=(from,to)=>({[from]:{main:[[{node:to,type:'main',index:0}]]}});
const write=(filename,name,nodes,connections)=>fs.writeFileSync(new URL(filename,dir),JSON.stringify({name,nodes,connections,active:false,settings:{executionOrder:'v1'}},null,2)+'\n');
for(const [i,action] of actions.entries()){
 const trigger=node('Workflow Input','executeWorkflowTrigger',{},[0,0],1);
 const run=code('Run mock tool',`const rentalTool = ${rentalTool.toString()};\nreturn $input.all().map(item => ({json:rentalTool(${JSON.stringify(action)},item.json.input ?? item.json)}));`,[240,0]);
 write(`0${i+1}-${action}.json`,`Rental demo / ${action}`,[trigger,run],link(trigger.name,run.name));
}
const map=Object.fromEntries(actions.map(a=>[a,'REPLACE_'+a.toUpperCase().replace('-','_')]));
const mainTrigger=node('Demo Manual Trigger','manualTrigger',{},[0,0]);
const fixture=code('Select demo request',`// Change this synthetic request to exercise another route.\nreturn [{json:{action:'period',input:{pickup:'2030-05-01T10:00:00Z',dropoff:'2030-05-03T10:00:00Z'}}}];`,[220,0]);
const router=code('Route action',`const map = ${JSON.stringify(map,null,2)};\nconst route = ${route.toString()};\nreturn $input.all().map(item => ({json: route(item.json,map)}));`,[440,0]);
const execute=node('Call linked tool','executeWorkflow',{source:'database',workflowId:{__rl:true,value:'={{ $json.workflowId }}',mode:'id'},options:{waitForSubWorkflow:true}},[660,0],1.1);
write('08-main-router.json','Rental demo / router',[mainTrigger,fixture,router,execute],{...link(mainTrigger.name,fixture.name),...link(fixture.name,router.name),...link(router.name,execute.name)});
const qaTrigger=node('QA Manual Trigger','manualTrigger',{},[0,0]);
const qa=code('Synthetic regression tests',`const rentalTool = ${rentalTool.toString()};\nconst p={pickup:'2030-05-01T10:00:00Z',dropoff:'2030-05-03T10:00:00Z'};\nconst q={...p,locationId:'city-demo',offerId:'eco-basic',requestId:'qa1'};\nconst tests=[['period',rentalTool('period',p).ok],['invalid',!rentalTool('period',{...p,dropoff:p.pickup}).ok],['quote',rentalTool('checkout',q).quote?.amountCents===24000],['guard',!rentalTool('pre-reservation',q).ok],['mock ID',rentalTool('pre-reservation',{...q,confirmed:true}).reservationId==='demo-qa1'],['payment mock',rentalTool('payment',{requestId:'qa1',reservationId:'demo-qa1',confirmed:true}).externalWrite===false]];\nif(tests.some(t=>!t[1])) throw Error('Fixture regression');\nreturn tests.map(([name,pass])=>({json:{name,pass}}));`,[240,0]);
write('09-qa.json','Rental demo / fixture QA',[qaTrigger,qa],link(qaTrigger.name,qa.name));
