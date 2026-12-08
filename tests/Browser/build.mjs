import fs from 'node:fs'
const D = process.argv[2]
let page = fs.readFileSync(`${D}/page.html`, 'utf8')
let chooser = fs.readFileSync(`${D}/chooser-thread.html`, 'utf8').split('<!--JS-->')[0]
let resource = fs.readFileSync(`${D}/chooser-resource.html`, 'utf8').split('<!--JS-->')[0]

const north = ['Alpha Park', 'Bravo Gardens', 'Charlie Reserve', 'København Zoo', 'Łódź Zoo', 'Æbeltoft Park',
  'Tierpark Straße', 'Zoológico Central', 'City Zoo', 'Hill-Top Farm', 'Lake (East) Aquarium']
const south = ['City Zoo', 'Delta Wildlife', 'Echo Bay Aquarium', 'Foxtrot Safari']
for (let i = 1; i <= 30; i++) south.push(`Riverside Park ${i}`)
let id = 1000
const ids = {}
const opt = name => { id++; ids[name + id] = id; return `<option value="${id}" data-prefix-class="label label--blue" data-has-help="">${name}</option>` }
const options = `<option value="0">No prefix</option>`
  + `<optgroup label="North">${north.map(opt).join('')}</optgroup>`
  + `<optgroup label="South">${south.map(opt).join('')}</optgroup>`
  + opt('Ungrouped One')
fs.writeFileSync(`${D}/ids.json`, JSON.stringify(ids))

chooser = chooser.replace(/(<select[^>]*>)[\s\S]*?(<\/select>)/g, `$1${options}$2`)
resource = resource.replace(/(<select[^>]*>)[\s\S]*?(<\/select>)/g, `$1${options}$2`)
  .replace(/data-pta-search-url="[^"]*"/, 'data-pta-search-url="http://127.0.0.1:8765/search"')
// the stub answers every search: the forum renders its own URL when an add-on listens, so it is
// replaced whatever it is
const withUrl = chooser.replace(/data-pta-search-url="[^"]*"/, 'data-pta-search-url="http://127.0.0.1:8765/search"')
const highThreshold = chooser.replace('data-pta-threshold="25"', 'data-pta-threshold="100"')

const body = `<form id="f1" action="http://127.0.0.1:8765/submitted" method="post">${withUrl}</form>
<form id="f2" action="http://127.0.0.1:8765/submitted" method="post">${highThreshold}</form>
<form id="f3" action="http://127.0.0.1:8765/submitted" method="post">${resource}</form>`

// the stub serves the forum's files from its own origin, so the page points there too
page = page.split(process.env.FORUM_URL).join('http://127.0.0.1:8765')
page = page.replace('<div class="p-body-pageContent">', `<div class="p-body-pageContent">${body}`)
page = page.replace('</body>', `<script src="/js/xf/prefix_menu.min.js" defer></script>
<script src="/js/hampel/prefix_type_ahead/type_ahead.js?_t=${Date.now()}" defer></script>
<link rel="stylesheet" href="/css.php?css=public%3Aprefix_menu.less%2Cpublic%3Ahampel_prefix_type_ahead.less&s=1&l=1&d=0"></body>`)
fs.writeFileSync(`${D}/harness.html`, page)
console.log('ids', Object.keys(ids).length)
