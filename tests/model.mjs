import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const read = name => readFile(new URL('../src/' + name + '.js', import.meta.url),'utf8');
const [catalog,app,documents] = await Promise.all(['catalog','app','documents'].map(read));
const warnings = [];
const {START_OPS,VARIANTS,diagText,protocolParts} = vm.runInNewContext(
  [catalog,app.split('const opsBox=')[0]+app.slice(app.indexOf('function joinRu('),app.indexOf('function implText(')),documents,
    '({START_OPS,VARIANTS,diagText,protocolParts})'].join('\n'),
  {console:{warn:(...args)=>warnings.push(args.join(' '))}}
);
const scenario = {A:{intro:'Под общей анестезией'}};
const sequence = ['blef_up','blef_trans','pinch','temporal'].map(key=>({
  ...START_OPS[key],key,protocolText:START_OPS[key].protocol
}));

assert.match(diagText(sequence),/^Z41\.1 Кожные избытки/);
assert.equal(diagText(sequence).match(/Z41\.1/g).length,1);
assert.match(diagText(sequence),/верхних век.*нижних век.*височной области/i);
assert.equal(diagText([sequence[0],sequence[0]]),diagText([sequence[0]]));
const assembled = protocolParts(scenario,sequence);
assert.deepEqual(Array.from(assembled.stages,stage=>stage.key),['blef_up','blef_trans','pinch','temporal']);
assert.match(assembled.intro,/трехкратной обработки/);
assert.equal(assembled.stages.filter(stage=>stage.text.includes('трехкратной обработки')).length,0);
assert.match(assembled.stages[0].text,/Гемостаз.*Швы.*Обработка/);

const facelift = ['forehead','smas'].map(key=>({...START_OPS[key],key,protocolText:START_OPS[key].protocol}));
const face = protocolParts(scenario,facelift);
assert.match(face.final,/Компрессионная асептическая повязка/);
assert.match(face.stages[1].text,/полуспиртовые повязки/i);
assert.equal(face.stages.filter(stage=>stage.text.includes(face.final)).length,0);
const single = protocolParts(scenario,[facelift[0]]);
assert.match(single.stages[0].text,/Круговая компрессионная повязка/);
assert.equal(single.final,'');

for(const [key,variant] of Object.entries(VARIANTS)){
  const {opts,apply} = variant;
  const defaults=Object.fromEntries(opts.map(x=>[x.id,x.def]));
  for(const option of opts){
    const values=option.choices?.map(([value])=>value)??(option.type==='check'?[true,false]:['4.8']);
    for(const value of values){
      const op={...START_OPS[key]};
      apply(op,{...defaults,[option.id]:value});
      assert.doesNotMatch(op.protocol,/\{(?:LOC|MM|V|T|CO2Z|CAPS|DIAST)\}/,key);
    }
  }
}
assert.deepEqual(warnings,[]);
console.log('Каталог, варианты, порядок, диагностика и части протокола проверены');
