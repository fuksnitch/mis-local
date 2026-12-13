import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const sources = await Promise.all(['library','variants','documents','app','settings'].map(name =>
  readFile(new URL('../src/' + name + '.js',import.meta.url),'utf8')));
const warnings = [];
const model = vm.runInNewContext(sources.join('\n') + '\n({START_OPERATIONS,OP_VARIANTS,resolveOperation,newCase,buildDocuments,starterProfile,recommendations})',
  {console:{warn:(...args) => warnings.push(args.join(' '))},structuredClone,crypto:globalThis.crypto});
const c = model.newCase();
const profile = model.starterProfile();

for (const op of model.START_OPERATIONS) {
  const baseline = model.resolveOperation(op,c);
  for (const value of [baseline.stage,baseline.name,baseline.diagnosis]) assert.doesNotMatch(value,/\{[A-Z]+\}/,op.id);
  for (const option of model.OP_VARIANTS[op.id]?.opts || []) {
    const settings = option.choices?.map(([id]) => id) ?? (option.type === 'check' ? [true,false] : ['4.8']);
    for (const value of settings) {
      c.options[op.id] = {[option.id]:value};
      const result = model.resolveOperation(op,c);
      assert.doesNotMatch(result.stage,/\{[A-Z]+\}/,op.id);
    }
  }
  delete c.options[op.id];
}
assert.deepEqual(warnings,[]);

c.date = '2030-02-28';
c.queue = ['blef_up','blef_low','pinch','forehead','smas'];
c.secondOn = true;
c.secondOps.add('blef_low');
c.overnight = true;
c.nights = 2;
c.opStart = '18:00';
c.opEnd = '02:00';
c.dischargeTime = '12:55';
c.prescriptions = [
  {op:'blef_up',audience:'both',text:'Условная схема 1'},
  {op:'blef_low',audience:'patient',text:'Условная схема 1'},
  {op:'pinch',audience:'history',text:'Условная схема 2'}
];
let docs = model.buildDocuments(c,profile);
const protocol = docs.find(doc => doc.id === 'protocol');
const row = (doc,key) => doc.rows.find(row => row.key === key).text;
assert.match(row(protocol,'name'),/верхних век.*нижних век.*Пинч.*лобно-височный.*SMAS/i);
assert.match(row(protocol,'end'),/01\.03\.2030, 02:00/);
assert.match(row(protocol,'duration'),/480/);
assert.equal(row(protocol,'diagnosis').match(/Z41\.1/g).length,1);
assert.match(row(protocol,'diagnosis'),/^Диагноз до и после оперативного вмешательства: Z41\.1 Кожные избытки/);
assert.match(row(protocol,'diagnosis'),/верхних век.*нижних век.*лобно-височной.*лица и шеи/i);
assert.equal(protocol.rows.filter(row => row.key === 'shared-dressing').length,1);
assert.equal(protocol.rows.filter(row => row.key.startsWith('dressing-')).length,0);
assert.match(row(protocol,'stage-blef_up'),/Гемостаз.*Обработка.*Стрипы/);
assert.match(row(protocol,'stage-smas'),/Обработка Бетадин, полуспиртовые повязки/);
assert.match(row(docs.at(-1),'discharge'),/02\.03\.2030, 12:55/);
assert.equal(docs.filter(doc => doc.id.startsWith('stay-')).length,3);
assert.equal(docs.at(-1).rows.filter(x => x.text === 'Условная схема 1').length,1);
assert.ok(docs.at(-2).rows.some(x => x.text === 'Условная схема 2'));
assert.ok(!docs.at(-1).rows.some(x => x.text === 'Условная схема 2'));

c.queue = ['smas','blef_up'];
docs = model.buildDocuments(c,profile);
assert.match(row(docs.find(doc => doc.id === 'protocol'),'name'),/SMAS.*верхних век/);
c.queue = ['smas'];
const single = model.buildDocuments(c,profile).find(doc => doc.id === 'protocol');
assert.match(row(single,'dressing-smas'),/Компрессионная асептическая повязка/);
const preparation = 'Операционное поле трехкратно обработано растворами антисептиков.';
for (const queue of [['lipofill_eye'], ['blef_up','lipofill_eye','lipofill_face']]) {
  c.queue = queue;
  const combined = model.buildDocuments(c,profile).find(doc => doc.id === 'protocol');
  assert.ok(row(combined,'intro').includes(preparation));
  assert.equal(combined.rows.flatMap(({text}) => text.match(/трехкратн/g) || []).length,1);
  assert.match(row(combined,'stage-lipofill_eye'),/тумесцентная инфильтрация/i);
}
c.queue = ['lipofill_eye'];
c.options.lipofill_eye = {omitHarvest:true};
const withoutHarvest = model.buildDocuments(c,profile).find(doc => doc.id === 'protocol');
assert.ok(!row(withoutHarvest,'intro').includes(preparation));
assert.equal(profile.staff.length,0);
assert.equal(profile.sets.length,0);
assert.deepEqual(Array.from(profile.header.lines),[]);
console.log('Модель, варианты операций, диагнозы, протокол и назначения проверены');
