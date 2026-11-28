const {test}=require('node:test');const assert=require('node:assert/strict');
const {validateEntityService}=require('../src/entity-service');
const {projectPanelEntities}=require('../src/panel-state');

test('Zufall und Wiederholen: nur gültige Werte erreichen Home Assistant',()=>{
 assert.deepEqual(validateEntityService('media_player.a','shuffle_set',{shuffle:false,extra:1}),{shuffle:false});
 for(const repeat of ['off','all','one'])assert.deepEqual(validateEntityService('media_player.a','repeat_set',{repeat}),{repeat});
 for(const [service,data] of [['shuffle_set',{}],['shuffle_set',{shuffle:'true'}],['repeat_set',{}],['repeat_set',{repeat:'immer'}],['repeat_set',{repeat:['all']}]])
  assert.throws(()=>validateEntityService('media_player.a',service,data),service+JSON.stringify(data));
});

test('Das Panel erfährt Zufall, Wiederholen und was das Gerät kann',()=>{
 const [player]=projectPanelEntities([{entityId:'media_player.a',domain:'media_player',visibleByDefault:true}],
  [{entity_id:'media_player.a',state:'playing',attributes:{shuffle:true,repeat:'one',supported_features:294912}}]);
 assert.equal(player.attributes.shuffle,true);assert.equal(player.attributes.repeat,'one');assert.equal(player.attributes.supported_features,294912);
});

test('Zufall und Wiederholen zentrieren ohne Flexbox im Knopf (alte iPads)',()=>{
 const css=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/mockup/mockup.css'),'utf8');
 const rules=css.split('}').filter(rule=>/\.play-mode(?![a-z])/.test(rule.split('{')[0]));
 assert.ok(rules.length>3);
 for(const rule of rules)assert.doesNotMatch(rule.split('{')[1]||'',/display:\s*(-webkit-)?(inline-)?flex/,rule);
});
