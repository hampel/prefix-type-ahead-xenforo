import fs from "node:fs"; globalThis.__fs = fs;
const PORT = 9333
const sleep = ms => new Promise(r => setTimeout(r, ms))
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json()
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise(r => ws.addEventListener('open', r))
let seq = 0; const pending = new Map(); const consoleLines = []; const requests = new Map()
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
  if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; const f = (d.stackTrace?.callFrames || [])[0]; consoleLines.push('EXC ' + JSON.stringify(d.exception?.description || d.text) + (f ? ` at ${f.url}:${f.lineNumber}` : d.url ? ` at ${d.url}:${d.lineNumber}` : '')) }
  if (m.method === 'Network.requestWillBeSent') requests.set(m.params.requestId, m.params.request.method + ' ' + m.params.request.url)
  if (m.method === 'Network.loadingFailed') consoleLines.push('NET ' + (requests.get(m.params.requestId) || m.params.requestId) + ' ' + m.params.errorText)
  if (m.method === 'Runtime.consoleAPICalled' && ['error','warning'].includes(m.params.type)) consoleLines.push(m.params.type + ' ' + m.params.args.map(a => a.value ?? a.description).join(' '))
})
const send = (method, params = {}) => new Promise(r => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })) })
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value }
const KEYS = { ArrowDown: 40, ArrowUp: 38, Enter: 13, Escape: 27 }
const key = async k => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: KEYS[k], nativeVirtualKeyCode: KEYS[k] }); await sleep(30) }
const type = async t => { await send('Input.insertText', { text: t }); await sleep(30) }
const clear = async () => { await ev(`(() => { const i = window.__menus['#f1'].querySelector('.js-hampelPtaInput'); i.select(); })()`); await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 }); await sleep(30) }
const box = async sel => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
const click = async sel => { const { x, y } = await box(sel); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); await sleep(400) }
const tap = async sel => { const { x, y } = await box(sel); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(600) }
const state = form => ev(`(() => {
  const f = document.querySelector('${form}')
  window.__menus = window.__menus || {}
  window.__menus['${form}'] = window.__menus['${form}'] || f.querySelector('.menu')
  const m = window.__menus['${form}']
  const mc = m.querySelector('.js-prefixMenuContent')
  const vis = el => !el.hidden && el.offsetParent !== null
  return {
    open: m.classList.contains('is-active'),
    boxShown: vis(m.querySelector('.js-hampelPtaFilter')),
    focused: document.activeElement === m.querySelector('.js-hampelPtaInput'),
    value: m.querySelector('.js-hampelPtaInput').value,
    rows: [...mc.querySelectorAll('.menu-row')].filter(r => !r.hidden).map(r => r.querySelector('[data-prefix-id]').textContent.trim() + (r.querySelector('.js-hampelPtaAka') ? ' [' + r.querySelector('.js-hampelPtaAka').textContent + ']' : '')),
    headers: [...mc.querySelectorAll('h3.menu-header')].filter(h => !h.hidden).map(h => h.textContent.trim()),
    none: vis(m.querySelector('.js-hampelPtaNone')),
    active: (mc.querySelector('.is-hampelPtaActive') || {}).textContent || null,
    selected: f.querySelector('.js-prefixSelect').value,
    label: f.querySelector('.js-activePrefix').textContent.trim(),
  }
})()`)

let failures = 0
const check = (name, cond, detail) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(detail))); if (!cond) failures++ }

await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: 'http://127.0.0.1:8765/harness.html' })
await sleep(2500)

await state('#f1'); await state('#f2')
let s = await state('#f1')
check('box enabled at 46 prefixes (threshold 25), not at threshold 100', await ev(`['#f1', '#f2', '#f3'].map(f => document.querySelector(f + ' .js-hampelPtaFilter').hidden).join() === 'false,true,false'`), await ev(`[...document.querySelectorAll('.js-hampelPtaFilter')].map(b => b.hidden)`))

await click('#f1 .menuTrigger')
s = await state('#f1')
check('mouse open: menu open, box shown, box focused', s.open && s.boxShown && s.focused, s)
check('unfiltered: every row shown', s.rows.length === 47 && s.headers.join() === 'North,South', s)

await type('kobenhavn')
s = await state('#f1')
check('folded ø: kobenhavn finds København Zoo alone', JSON.stringify(s.rows) === JSON.stringify(['København Zoo', 'No prefix']) && s.headers.join() === 'North', s)

await clear(); await type('lodz')
s = await state('#f1'); check('ł and accents fold: lodz', s.rows[0] === 'Łódź Zoo' && s.rows.length === 2, s)
await clear(); await type('strasse')
s = await state('#f1'); check('ß folds to ss: strasse', s.rows[0] === 'Tierpark Straße', s)
await clear(); await type('aebeltoft')
s = await state('#f1'); check('æ folds to ae', s.rows[0] === 'Æbeltoft Park', s)
await clear(); await type('zoologico')
s = await state('#f1'); check('decomposing accent folds', s.rows[0] === 'Zoológico Central', s)
await clear(); await type('top')
s = await state('#f1'); check('word after a hyphen', s.rows[0] === 'Hill-Top Farm', s)
await clear(); await type('east')
s = await state('#f1'); check('word after a parenthesis', s.rows[0] === 'Lake (East) Aquarium', s)
await clear(); await type('lpha')
s = await state('#f1'); check('not inside a word', s.rows.length === 1 && s.none, s)
await clear(); await type('zoo city')
s = await state('#f1'); check('every word, any order; same title in two groups keeps both headings', JSON.stringify(s.rows) === JSON.stringify(['City Zoo', 'City Zoo', 'No prefix']) && s.headers.join() === 'North,South', s)
await clear(); await type('ungrouped')
s = await state('#f1'); check('ungrouped prefix found, no headings', s.rows[0] === 'Ungrouped One' && s.headers.length === 0, s)

await clear(); await type('former')
s = await state('#f1'); check('before the server answers: no title match', s.rows.length === 1 && s.none, s)
await sleep(800)
s = await state('#f1'); check('server name added, unknown id dropped', JSON.stringify(s.rows) === JSON.stringify(['Bravo Gardens [Former Bravo Name]', 'No prefix']) && !s.none, s)
// the stub writes the log on its first search, so a missing file is a check that fails, not a crash
function searchLog ()
{
  const file = process.argv[2] + '/search-log.json'
  return require_fs().existsSync(file) ? JSON.parse(require_fs().readFileSync(file, 'utf8')) : []
}
const log = searchLog()
check('one request after the pause, with content type, 46 ids and a token', log.length === 1 && log[0].q === 'former' && log[0].content_type === 'thread' && log[0].n === 46 && log[0].token, log)

await key('Escape')
s = await state('#f1'); check('Escape with text clears it, menu stays open', s.open && s.value === '' && s.rows.length === 47, s)
await key('Escape')
s = await state('#f1'); check('Escape when empty closes the menu', !s.open, s)

await click('#f1 .menuTrigger')
await type('riverside park 1')
s = await state('#f1'); check('riverside park 1 matches 1 and 10-19', s.rows.length === 12, s)
await key('ArrowDown'); await key('ArrowDown')
s = await state('#f1'); check('ArrowDown moves the highlight', s.active === 'Riverside Park 10', s)
await key('Enter'); await sleep(300)
s = await state('#f1')
check('Enter chooses the highlighted prefix, closes the menu, clears the box', s.selected !== '0' && s.label === 'Riverside Park 10' && !s.open && s.value === '', s)
check('Enter did not submit the form', !require_fs().existsSync(process.argv[2] + '/submitted.txt'), null)

await click('#f1 .menuTrigger'); await type('alpha'); await key('Enter'); await sleep(300)
s = await state('#f1'); check('Enter with one match chooses it', s.label === 'Alpha Park', s)

await click('#f2 .menuTrigger')
s = await state('#f2'); check('below threshold (100): no box, stock menu', s.open && !s.boxShown && s.rows.length === 47, s)
await key('Escape'); await ev(`document.body.click()`); await sleep(300)

await state('#f3')
check('resource chooser: rendered for its type', await ev(`document.querySelector('#f3 [data-pta-content-type]').dataset.ptaContentType === 'resource'`), null)
await click('#f3 .menuTrigger')
s = await state('#f3'); check('resource chooser: box shown and focused', s.open && s.boxShown && s.focused, s)
await type('kobenhavn')
s = await state('#f3'); check('resource chooser: filters by title', JSON.stringify(s.rows) === JSON.stringify(['København Zoo', 'No prefix']), s)
await ev(`(() => { const i = window.__menus['#f3'].querySelector('.js-hampelPtaInput'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
await type('former'); await sleep(800)
s = await state('#f3'); check('resource chooser: server name added', JSON.stringify(s.rows) === JSON.stringify(['Bravo Gardens [Former Bravo Name]', 'No prefix']), s)
const rlog = searchLog()
const rlast = rlog[rlog.length - 1] || {}
check('resource chooser: its request names the resource type', rlast.q === 'former' && rlast.content_type === 'resource' && rlast.n === 46 && rlast.token, rlog)
await key('Escape'); await key('Escape'); await sleep(300)

await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
await ev(`document.activeElement && document.activeElement.blur()`)
await tap('#f1 .menuTrigger')
s = await state('#f1'); check('touch open: box shown, not focused', s.open && s.boxShown && !s.focused, s)

await send('Page.captureScreenshot', { format: 'png' }).then(r => require_fs().writeFileSync(process.argv[2] + '/touch.png', Buffer.from(r.result.data, 'base64')))
// The stub passes the forum's reads through and refuses every other request, so nothing is
// written to the forum. XenForo's own background POSTs are refused with them: the login
// keep-alive, and the job trigger when jobs are queued. Each refusal surfaces in the console as
// core's "Network response was not ok", and that is the harness. Any other refused request, or
// anything else in the console, is a failure.
const refusedFile = process.argv[2] + '/refused.json'
const refused = require_fs().existsSync(refusedFile) ? JSON.parse(require_fs().readFileSync(refusedFile, 'utf8')) : []
const background = /^POST \/(index\.php\?)?(login\/keep-alive|job\.php)$/
check('the stub refused only XenForo\'s background requests', refused.every(r => background.test(r)), refused)
const unexplained = consoleLines.filter(l => !(refused.length
  && /^EXC "(Uncaught \(in promise\) )?Error: Network response was not ok\.[^"]*" at http:\/\/127\.0\.0\.1:8765\/js\/xf\/core(-compiled)?\.js/.test(l)))
check('no console errors or failed requests', unexplained.length === 0, unexplained)
console.log(failures ? `${failures} FAILED` : 'ALL PASSED')
process.exit(failures ? 1 : 0)
function require_fs() { return globalThis.__fs }
