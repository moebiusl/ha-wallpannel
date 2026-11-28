const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createSettingsAuth } = require('../src/settings-auth');

test('Verwaltungsänderungen benötigen eine gültige PIN-Sitzung und eigenen Header', async () => {
  const app = express(); const auth = createSettingsAuth('5678');
  app.use(express.json()); app.use(auth.guard);
  app.post('/api/settings/unlock', auth.unlock);
  app.post('/api/panel-config', (_, res) => res.json({ok:true}));
  app.delete('/api/tablets/test', (_, res) => res.json({ok:true}));
  app.post('/api/panel/reload', (_, res) => res.json({ok:true}));
  app.post('/api/tablets/notify', (_, res) => res.json({ok:true}));
  app.post('/api/lights/:id/rename', (_, res) => res.json({ok:true}));
  app.post('/api/lights/:id/room', (_, res) => res.json({ok:true}));
  app.post('/api/light-groups', (_, res) => res.json({ok:true}));
  app.post('/api/meters/:kind', (_, res) => res.json({ok:true}));
  app.post('/api/house-settings', (_, res) => res.json({ok:true}));
  app.delete('/api/doorbell/history', (_, res) => res.json({ok:true}));
  app.delete('/api/doorbell/history/:id', (_, res) => res.json({ok:true}));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body={}, headers={}) => fetch(base+path, {method:'POST', headers:{'Content-Type':'application/json',...headers}, body:JSON.stringify(body)});
  try {
    assert.equal((await post('/api/panel-config')).status, 401);
    assert.equal((await post('/api/panel/reload',{target:'all'})).status,401);
    assert.equal((await post('/api/lights/light.esstisch_4/rename',{name:'X'})).status,401);
    assert.equal((await post('/api/lights/group:auto:kueche:esstisch/room',{areaId:'kueche'})).status,401);
    assert.equal((await post('/api/light-groups',{type:'auto',enabled:true})).status,401);
    assert.equal((await post('/api/meters/gas',{value:1})).status,401);
    // Schreibweisen, die Express derselben Route zuordnet, dürfen die PIN nicht umgehen.
    for (const path of ['/api/meters/gas/','/API/meters/gas','/api/Meters/gas//','/api/panel-config/','/API/Panel-Config','/api/panel/reload/','/API/light-groups','/api/lights/light.a/Rename/']) {
      const status = (await post(path)).status;
      assert.ok(status === 401 || status === 404, path + ' → ' + status);
    }
    assert.equal((await fetch(base+'/API/tablets/test/',{method:'DELETE',headers:{'Content-Type':'application/json'}})).status,401);
    assert.equal((await post('/api/house-settings',{water:{enabled:false}})).status,401);
    assert.equal((await post('/API/House-Settings/')).status,401);
    const remove = (path, headers={}) => fetch(base+path,{method:'DELETE',headers});
    for (const path of ['/api/doorbell/history','/api/doorbell/history/','/API/Doorbell/History','/api/doorbell/history/1800000000000','/api/Doorbell/history/1800000000000/']) { assert.equal((await remove(path)).status,401,path); }
    assert.equal((await post('/api/tablets/notify/')).status,200);
    assert.equal((await post('/api/settings/unlock', {pin:'0000'})).status,401);
    const unlocked = await post('/api/settings/unlock', {pin:'5678'});
    assert.equal(unlocked.status,200);
    const cookieHeader = unlocked.headers.get('set-cookie');
    assert.match(cookieHeader,/HttpOnly/); assert.match(cookieHeader,/SameSite=Strict/);
    const cookie = cookieHeader.split(';')[0];
    assert.equal((await post('/api/panel-config',{}, {Cookie:cookie})).status,401);
    const headers = {Cookie:cookie,'X-Wallpanel-Admin':'1'};
    assert.equal((await post('/api/panel-config',{},headers)).status,200);
    assert.equal((await post('/api/panel/reload',{target:'all'},headers)).status,200);
    assert.equal((await post('/api/lights/light.esstisch_4/rename',{name:'X'},headers)).status,200);
    assert.equal((await post('/api/light-groups',{type:'auto',enabled:true},headers)).status,200);
    assert.equal((await post('/api/meters/gas',{value:1},headers)).status,200);
    assert.equal((await post('/api/house-settings',{},headers)).status,200);
    assert.equal((await fetch(base+'/api/doorbell/history/1800000000000',{method:'DELETE',headers})).status,200);
    assert.equal((await post('/api/panel-config',{}, {...headers,Cookie:cookie.slice(0,-1)+(cookie.endsWith('a')?'b':'a')})).status,401);
    assert.equal((await fetch(base+'/api/tablets/test',{method:'DELETE',headers})).status,200);
    assert.equal((await post('/api/tablets/notify')).status,200);
    for(let i=0;i<5;i++)assert.equal((await post('/api/settings/unlock',{pin:'0000'})).status,401);
    assert.equal((await post('/api/settings/unlock',{pin:'5678'})).status,429);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
