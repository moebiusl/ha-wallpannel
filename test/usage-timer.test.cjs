const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const T=require('../src/usage-timer');
const NOW=1793600000000,S=1000;
const st=(state,unit)=>({state:String(state),attributes:{unit_of_measurement:unit}});
const sources=[{kind:'water',statIds:['sensor.wasser']},{kind:'gas',statIds:['sensor.gas']},{kind:'grid',statIds:['sensor.netz_a','sensor.netz_b']}];
const states={'sensor.wasser':st(123.456,'m³'),'sensor.gas':st(50.5,'m³'),'sensor.netz_a':st(1000,'kWh'),'sensor.netz_b':st(500000,'Wh')};
const read=(over={})=>T.readTotals(sources,id=>({...states,...over})[id]);
const empty={running:null,history:[],counter:0};

test('Zählerstände: Einheiten werden umgerechnet, mehrere Stromzähler addiert',()=>{
  const r=read();assert.equal(r.water,123456);assert.equal(r.gas,50.5);assert.equal(r.gasUnit,'m³');assert.equal(r.power,1500);
  assert.equal(read({'sensor.wasser':st(200,'L')}).water,200);
  assert.equal(read({'sensor.gas':st(10,'kWh')}).gasUnit,'kWh');
});

test('Zählerstände: fehlende, unlesbare oder unbekannte Werte werden null statt falscher Zahl',()=>{
  assert.equal(read({'sensor.wasser':st('unavailable','m³')}).water,null);
  assert.equal(read({'sensor.wasser':st(5,'gal')}).water,null);
  assert.equal(read({'sensor.netz_b':st('unknown','Wh')}).power,null,'ein fehlender Tarif macht den Strom unbekannt');
  assert.equal(read({'sensor.gas':st(5,'ft³')}).gas,null);
  const none=T.readTotals([],()=>undefined);assert.deepEqual([none.water,none.power,none.gas],[null,null,null]);
  assert.equal(T.readTotals(sources,()=>({state:'',attributes:{}})).water,null,'leerer Text ist keine 0');
});

test('Start und Stopp: Verbrauch ist die Differenz, Dauer in Sekunden, Verlauf neu zuerst',()=>{
  let s=T.startTimer(empty,NOW,read(),' Kind 1 ');assert.equal(s.running.label,'Kind 1');
  const again=T.startTimer(s,NOW+5*S,read({'sensor.wasser':st(999,'m³')}));assert.equal(again,s,'zweiter Start ändert nichts');
  const later=read({'sensor.wasser':st(123.496,'m³'),'sensor.netz_a':st(1000.25,'kWh'),'sensor.gas':st(50.61,'m³')});
  const {state,entry}=T.stopTimer(s,NOW+9*60*S,later);
  assert.equal(state.running,null);assert.equal(entry.seconds,540);assert.equal(entry.water,40);assert.equal(entry.power,0.25);assert.equal(entry.gas,0.11);assert.equal(entry.label,'Kind 1');
  assert.deepEqual(state.history.map(e=>e.id),[entry.id]);
  const s2=T.stopTimer(T.startTimer(state,NOW+99999*S,later),NOW+99999*S+60*S,later).state;assert.equal(s2.history.length,2);assert.notEqual(s2.history[0].id,entry.id);
});

test('Stopp ohne Lauf, zu kurze Läufe und Zählerrücksetzung',()=>{
  assert.equal(T.stopTimer(empty,NOW,read()).entry,null);
  const quick=T.stopTimer(T.startTimer(empty,NOW,read()),NOW+2*S,read());assert.equal(quick.entry,null);assert.equal(quick.state.running,null);assert.equal(quick.state.history.length,0);
  const s=T.startTimer(empty,NOW,read());
  const reset=T.stopTimer(s,NOW+60*S,read({'sensor.wasser':st(0.5,'m³')}));assert.equal(reset.entry.water,null,'Zähler zurückgesetzt: unbekannt statt negativ');
  assert.equal(reset.entry.power,0);
  const noPower=T.stopTimer(T.startTimer(empty,NOW,read({'sensor.netz_a':st('unavailable','kWh')})),NOW+60*S,read());assert.equal(noPower.entry.power,null);
  const unit=T.stopTimer(T.startTimer(empty,NOW,read()),NOW+60*S,read({'sensor.gas':st(9,'kWh')}));assert.equal(unit.entry.gas,null,'Einheit hat gewechselt');
});

test('Live-Werte während des Laufs',()=>{
  const s=T.startTimer(empty,NOW,read());
  const u=T.usageSince(s.running,read({'sensor.wasser':st(123.5,'m³')}),NOW+30*S);assert.equal(u.seconds,30);assert.equal(u.water,44);
});

test('Verlauf: höchstens 200 Einträge, Etikett ändern und löschen',()=>{
  let s=empty;for(let i=0;i<205;i++){s=T.stopTimer(T.startTimer(s,NOW+i*1e6,read()),NOW+i*1e6+60*S,read()).state;}
  assert.equal(s.history.length,T.MAX_ENTRIES);assert.equal(s.history[0].startedAt,NOW+204*1e6,'neuester zuerst');
  const id=s.history[3].id;
  s=T.relabel(s,id,'  <b>Eltern</b>  ');assert.equal(s.history[3].label,'b Eltern /b','Spitzklammern werden entfernt');
  s=T.relabel(s,id,'x'.repeat(100));assert.equal(s.history[3].label.length,T.LABEL_MAX);
  s=T.removeEntry(s,id);assert.equal(s.history.length,T.MAX_ENTRIES-1);assert.ok(!s.history.some(e=>e.id===id));
  assert.equal(T.removeEntry(s,'gibtsnicht').history.length,s.history.length);
});

test('Speichern: Neustart behält Lauf und Verlauf, kaputte Datei und fremde Werte schaden nicht',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ut-')),file=path.join(dir,'sub','usage-timer.json');
  const a=T.createUsageTimerStore(file);a.start(NOW,read(),'Kind 2');
  let b=T.createUsageTimerStore(file);assert.equal(b.get().running.label,'Kind 2');assert.equal(b.get().running.start.water,123456);
  b.stop(NOW+120*S,read({'sensor.wasser':st(123.5,'m³')}));
  const c=T.createUsageTimerStore(file);assert.equal(c.get().running,null);assert.equal(c.get().history.length,1);assert.equal(c.get().history[0].water,44);
  fs.writeFileSync(file,'{kaputt');assert.deepEqual(T.createUsageTimerStore(file).get(),empty);
  const dirty=T.cleanState({running:{startedAt:'x',start:{}},history:[{id:'../../x',startedAt:NOW,endedAt:NOW,seconds:1},{id:'abcdef123456',startedAt:NOW,endedAt:NOW+1,seconds:-5},{id:'abcdef123456',startedAt:NOW,endedAt:NOW+1000,seconds:1,water:'viel',power:-1,label:'<script>'}]});
  assert.equal(dirty.running,null);assert.equal(dirty.history.length,1);assert.equal(dirty.history[0].water,null);assert.equal(dirty.history[0].power,null);assert.equal(dirty.history[0].label,'script');
  assert.deepEqual(T.cleanState(null),empty);assert.deepEqual(T.cleanState({history:'x'}),empty);
});

test('Ohne Person heißt der Timer „Timer N“ und zählt hoch, mit Person bleibt der Zähler stehen',()=>{
  let s=T.startTimer(empty,NOW,read());assert.equal(s.running.label,'Timer 1');assert.equal(s.counter,1);
  s=T.stopTimer(s,NOW+60*S,read()).state;assert.equal(s.history[0].label,'Timer 1');assert.equal(s.counter,1,'Stopp ändert den Zähler nicht');
  s=T.startTimer(s,NOW+100*S,read(),'Kind 1');assert.equal(s.running.label,'Kind 1');assert.equal(s.counter,1);
  s=T.stopTimer(s,NOW+200*S,read()).state;
  s=T.startTimer(s,NOW+300*S,read(),'   ');assert.equal(s.running.label,'Timer 2','nur Leerzeichen zählt als ohne Person');
  const kept=T.stopTimer(T.startTimer(T.stopTimer(s,NOW+360*S,read()).state,NOW+400*S,read()),NOW+500*S,read()).state;
  assert.equal(kept.counter,3);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ut-')),file=path.join(dir,'u.json');
  const a=T.createUsageTimerStore(file);a.start(NOW,read());a.stop(NOW+60*S,read());
  const b=T.createUsageTimerStore(file);b.start(NOW+90*S,read());assert.equal(b.get().running.label,'Timer 2','Zähler übersteht den Neustart');
  assert.equal(T.cleanState({counter:-4}).counter,0);assert.equal(T.cleanState({counter:'x'}).counter,0);
});

test('Personenliste: gekürzt, ohne Doppelte und Leere, höchstens 8',()=>{
  assert.deepEqual(T.cleanPeople([' Anna ','anna','Ben','','<b>',null,5,'x'.repeat(60)]),['Anna','Ben','b','x'.repeat(T.LABEL_MAX)]);
  assert.equal(T.cleanPeople(Array.from({length:20},(_,i)=>'P'+i)).length,T.MAX_PEOPLE);
  assert.deepEqual(T.cleanPeople('kaputt',['Alt']),['Alt']);assert.deepEqual(T.cleanPeople([]),[]);
});
