import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const source=read('settings.js').split('\nlet profile;')[0];
const ctx=vm.createContext({
  crypto:webcrypto, structuredClone, assert,
  document:{documentElement:{outerHTML:''},getElementById:()=>({textContent:'null'})},
  START_GROUPS:['Demo'], START_OPS:{demo:{group:'Demo'}}
});
vm.runInContext(source+`
  const fresh=defaultProfile();
  assert.equal(fresh.recommendations.length,17);
  assert.ok(fresh.recommendations.every(set=>set.ops.length===0 && set.items.length===1 && set.items[0].text));
  const legacy={...fresh,starterRecommendationsVersion:undefined,recommendations:[
    {id:"mine",label:"Свой",ops:["demo"],items:[{id:"mine_row",text:fresh.recommendations[0].items[0].text}]}
  ]};
  const migrated=readProfile(legacy);
  assert.equal(migrated.recommendations.length,17);
  assert.equal(migrated.recommendations[0].id,"mine");
  assert.equal(migrated.recommendations[0].ops[0],"demo");
  migrated.recommendations[1].items[0].text="Локальная правка";
  assert.equal(readProfile(migrated).recommendations[1].items[0].text,"Локальная правка");
  const cleared=readProfile({...migrated,recommendations:[]});
  assert.equal(cleared.recommendations.length,0);
`,ctx);
const caseSource=read('case.js');
const readCaseFn=caseSource.slice(caseSource.indexOf('function uniqueRecommendationTexts'),caseSource.indexOf('function renderRecommendations'));
vm.runInContext(readCaseFn+`
  const caseRecommendations=[];
  function renderRecommendations(){}
  function schedule(){}
  const sample=defaultProfile().recommendations[0];
  assert.equal(caseRecommendations.length,0);
  addRecommendationSet(sample);
  addRecommendationSet(sample);
  assert.equal(caseRecommendations.length,1);
  assert.equal(caseRecommendations[0].text,sample.items[0].text);
`,ctx);
console.log('Starter recommendations, migration, edits, deletion and manual deduplication passed.');
