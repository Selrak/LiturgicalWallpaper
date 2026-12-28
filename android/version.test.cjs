const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');

test('header and About track the Android version through developer mode changes', () => {
  const assets = __dirname + '/app/src/main/assets/';
  const html = readFileSync(assets + 'index.html', 'utf8');
  assert.match(html, /Paris · Rite romain<span id="headerVersion"><\/span><\/p>/);
  assert.match(html, /id="aboutVersion"/);

  const source = readFileSync(assets + 'app.js', 'utf8');
  const elements = {};
  const $ = id => elements[id] ??= {
    addEventListener(type, handler) { this[type] = handler; }
  };
  let developer = false;
  const Native = {
    appVersion: () => '12.34.56',
    setDeveloper(on) { developer = on; }
  };
  runInNewContext(source.slice(source.indexOf('const appVersion='), source.indexOf("$('gettingStartedAdd').addEventListener")),
    {$, Native, developerMode: () => developer});
  assert.equal($('headerVersion').textContent, ' · V12.34.56');
  $('aboutOpen').click();
  assert.equal($('aboutVersion').textContent, 'Version 12.34.56');
  for (let i = 0; i < 7; i++) $('aboutVersion').click();
  assert.equal($('aboutVersion').textContent, 'Version 12.34.56 · mode développeur');
});
