const CAT_EMOJI = { Tops:'👕', Bottoms:'👖', Dresses:'👗', Shoes:'👟', Outerwear:'🧥', Accessories:'👜' };
const COLORS = [
  {name:'White',hex:'#f5f5f5'},{name:'Cream',hex:'#f5f0e0'},{name:'Black',hex:'#1a1a1a'},
  {name:'Gray',hex:'#9e9e9e'},{name:'Navy',hex:'#1a2e52'},{name:'Blue',hex:'#4a90c4'},
  {name:'Sky',hex:'#87ceeb'},{name:'Teal',hex:'#4a9a8a'},{name:'Green',hex:'#5a9a5a'},
  {name:'Olive',hex:'#7a8a3a'},{name:'Yellow',hex:'#e8c83a'},{name:'Orange',hex:'#e8823a'},
  {name:'Red',hex:'#c84040'},{name:'Pink',hex:'#e88a9a'},{name:'Blush',hex:'#d4a0a0'},
  {name:'Purple',hex:'#8a5ab4'},{name:'Brown',hex:'#8a5a3a'},{name:'Tan',hex:'#c8a06a'},
];
const FL_SIZES = {
  Tops:[130,155], Bottoms:[120,150], Dresses:[130,175],
  Shoes:[110,85], Outerwear:[140,165], Accessories:[90,90]
};

let clothes = [];
let currentOutfit = [];
let genVibeFilter = 'all';
let genWeatherFilter = 'all';
let currentImgData = null;
let personImgData = null;
let selectedGarmentId = null;

document.addEventListener('DOMContentLoaded', () => {
  buildColorDots();
  setupNav();
  setupAddItem();
  setupGenerate();
  setupStylist();
  setupTryOn();
  loadClothes();
});

// ── NAVIGATION ────────────────────────────────────────────────
function setupNav() {
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });
}

function switchTab(name) {
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('on', t.dataset.tab === name));
  document.querySelectorAll('.page').forEach(p => p.classList.remove('on'));
  document.getElementById('page-' + name).classList.add('on');
  if (name === 'closet') renderCloset();
  if (name === 'saved') loadSaved();
  if (name === 'tryon') renderTryOnPicker();
}

// ── API ───────────────────────────────────────────────────────
async function api(url, method = 'GET', body = null) {
  const opts = { method, headers: {} };
  if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  return res.json();
}

// ── CLOTHES ───────────────────────────────────────────────────
async function loadClothes() {
  clothes = await api('/api/clothes');
  updateStats();
  renderCloset();
}

function updateStats() {
  document.getElementById('totalCount').textContent = clothes.length + ' items';
}

function renderCloset(filter = 'all') {
  const grid = document.getElementById('cgrid');
  const empty = document.getElementById('cempty');
  let items = clothes;
  if (filter === 'fav') items = clothes.filter(c => c.is_favorite);
  else if (filter !== 'all') items = clothes.filter(c => c.category === filter);

  if (clothes.length === 0) { empty.style.display = 'block'; grid.innerHTML = ''; return; }
  empty.style.display = 'none';

  grid.innerHTML = items.map(item => `
    <div class="ccard">
      <div class="iw">
        ${item.image_data
          ? `<img src="${item.image_data}" alt="${item.name}">`
          : `<span class="pe">${CAT_EMOJI[item.category] || '👕'}</span>`}
        ${item.in_laundry ? '<div class="lbadge">In Laundry</div>' : ''}
        <button class="fbtn" onclick="toggleFav(${item.id}, this)">${item.is_favorite ? '❤️' : '🤍'}</button>
      </div>
      <div class="cb">
        <div class="cl">${item.category}</div>
        <div class="cn">${item.name}</div>
        <div class="tr">
          ${item.color ? `<span class="mtag">${item.color}</span>` : ''}
          ${item.vibes.slice(0,1).map(v => `<span class="mtag">${v}</span>`).join('')}
          <span class="mtag" style="cursor:pointer;background:${item.in_laundry?'#fce8e8':'#e8f4f8'};color:${item.in_laundry?'#c84040':'#2a6a8a'}"
            onclick="toggleLaundry(${item.id}, this)">${item.in_laundry ? '🧺 Laundry' : '✓ Clean'}</span>
        </div>
      </div>
    </div>
  `).join('');

  document.querySelectorAll('#page-closet .chip').forEach(c => {
    c.addEventListener('click', () => {
      document.querySelectorAll('#page-closet .chip').forEach(x => x.classList.remove('on'));
      c.classList.add('on');
      renderCloset(c.dataset.filter);
    });
  });
}

async function toggleFav(id, btn) {
  const item = clothes.find(c => c.id === id);
  if (!item) return;
  item.is_favorite = !item.is_favorite;
  btn.textContent = item.is_favorite ? '❤️' : '🤍';
  await api(`/api/clothes/${id}`, 'PATCH', { is_favorite: item.is_favorite });
}

async function toggleLaundry(id, badge) {
  const item = clothes.find(c => c.id === id);
  if (!item) return;
  item.in_laundry = !item.in_laundry;
  badge.textContent = item.in_laundry ? '🧺 Laundry' : '✓ Clean';
  badge.style.background = item.in_laundry ? '#fce8e8' : '#e8f4f8';
  badge.style.color = item.in_laundry ? '#c84040' : '#2a6a8a';
  await api(`/api/clothes/${id}`, 'PATCH', { in_laundry: item.in_laundry });
}

// ── ADD ITEM ──────────────────────────────────────────────────
function setupAddItem() {
  const dropz = document.getElementById('dropz');
  const fileInput = document.getElementById('fileInput');
  const chooseBtn = document.getElementById('choosePhotoBtn');

  chooseBtn.addEventListener('click', e => { e.stopPropagation(); fileInput.click(); });
  dropz.addEventListener('click', () => fileInput.click());
  dropz.addEventListener('dragover', e => { e.preventDefault(); dropz.classList.add('drag'); });
  dropz.addEventListener('dragleave', () => dropz.classList.remove('drag'));
  dropz.addEventListener('drop', e => {
    e.preventDefault(); dropz.classList.remove('drag');
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) readFile(file);
  });
  fileInput.addEventListener('change', e => { if (e.target.files[0]) readFile(e.target.files[0]); });

  document.querySelectorAll('.tbtn:not(.multi)').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll(`[data-group="${btn.dataset.group}"]`).forEach(b => b.classList.remove('sel'));
      btn.classList.add('sel');
    });
  });

  document.querySelectorAll('.tbtn.multi').forEach(btn => {
    btn.addEventListener('click', () => {
      const cls = btn.dataset.group === 'vibe' ? 'vsel' : 'wsel';
      btn.classList.toggle(cls);
    });
  });

  document.getElementById('favtog').addEventListener('click', function() { this.classList.toggle('on'); });
  document.getElementById('laundrytog').addEventListener('click', function() { this.classList.toggle('on'); });
  document.getElementById('saveItemBtn').addEventListener('click', saveItem);
}

function readFile(file) {
  const reader = new FileReader();
  reader.onload = e => {
    currentImgData = e.target.result;
    document.getElementById('pthumb').src = currentImgData;
    document.getElementById('tform').classList.add('on');
  };
  reader.readAsDataURL(file);
}

function buildColorDots() {
  document.getElementById('cdots').innerHTML = COLORS.map(c =>
    `<div class="cdot" title="${c.name}" style="background:${c.hex};${c.hex==='#f5f5f5'||c.hex==='#f5f0e0'?'border-color:#ccc':''}" onclick="selectColor(this)"></div>`
  ).join('');
}

function selectColor(el) {
  document.querySelectorAll('.cdot').forEach(d => d.classList.remove('sel'));
  el.classList.add('sel');
}

async function saveItem() {
  const name = document.getElementById('iname').value.trim() || 'Untitled';
  const catEl = document.querySelector('[data-group="cat"].sel');
  if (!catEl) { showToast('Please select a category'); return; }
  const vibes = [...document.querySelectorAll('[data-group="vibe"].vsel')].map(b => b.textContent);
  const weathers = [...document.querySelectorAll('[data-group="weather"].wsel')].map(b => b.textContent);
  const colorEl = document.querySelector('.cdot.sel');
  const result = await api('/api/clothes', 'POST', {
    name,
    category: catEl.textContent,
    vibes,
    weathers,
    color: colorEl ? colorEl.title : '',
    is_favorite: document.getElementById('favtog').classList.contains('on'),
    in_laundry: document.getElementById('laundrytog').classList.contains('on'),
    image_data: currentImgData || ''
  });
  if (result.success) {
    await loadClothes();
    resetAddForm();
    showToast('Item saved to closet!');
    switchTab('closet');
  }
}

function resetAddForm() {
  document.getElementById('iname').value = '';
  document.querySelectorAll('.tbtn').forEach(b => b.classList.remove('sel','vsel','wsel'));
  document.querySelectorAll('.cdot').forEach(d => d.classList.remove('sel'));
  document.getElementById('favtog').classList.remove('on');
  document.getElementById('laundrytog').classList.remove('on');
  document.getElementById('tform').classList.remove('on');
  document.getElementById('pthumb').src = '';
  document.getElementById('fileInput').value = '';
  currentImgData = null;
}

// ── GENERATE OUTFIT ───────────────────────────────────────────
function setupGenerate() {
  document.querySelectorAll('[data-gfilter]').forEach(chip => {
    chip.addEventListener('click', () => {
      const type = chip.dataset.gfilter;
      document.querySelectorAll(`[data-gfilter="${type}"]`).forEach(c => c.classList.remove('on'));
      chip.classList.add('on');
      if (type === 'vibe') genVibeFilter = chip.dataset.val;
      else genWeatherFilter = chip.dataset.val;
    });
  });
  document.getElementById('genBtn').addEventListener('click', generateOutfit);
  document.getElementById('regenBtn').addEventListener('click', generateOutfit);
  document.getElementById('saveOutfitBtn').addEventListener('click', saveOutfit);
}

function generateOutfit() {
  let pool = clothes.filter(c => !c.in_laundry);
  if (genVibeFilter !== 'all') pool = pool.filter(c => c.vibes.includes(genVibeFilter));
  if (genWeatherFilter !== 'all') pool = pool.filter(c => c.weathers.includes(genWeatherFilter) || c.weathers.length === 0);

  const pick = cat => {
    const items = pool.filter(c => c.category === cat);
    if (!items.length) return null;
    const favs = items.filter(c => c.is_favorite);
    const src = (favs.length && Math.random() < 0.6) ? favs : items;
    return src[Math.floor(Math.random() * src.length)];
  };

  const top = pick('Tops'), bottom = pick('Bottoms'), shoes = pick('Shoes');
  const dress = pick('Dresses'), outer = pick('Outerwear'), acc = pick('Accessories');

  let outfit = [];
  if (dress && shoes) {
    outfit = [dress, shoes];
    if (outer) outfit.push(outer);
    if (acc) outfit.push(acc);
  } else if (top && bottom && shoes) {
    outfit = [top, bottom, shoes];
    if (outer) outfit.push(outer);
    if (acc) outfit.push(acc);
  } else {
    document.getElementById('odisp').style.display = 'none';
    document.getElementById('flatlayWrap').style.display = 'none';
    document.getElementById('gempty').style.display = 'block';
    return;
  }

  currentOutfit = outfit;
  document.getElementById('gempty').style.display = 'none';
  document.getElementById('odisp').style.display = 'block';
  document.getElementById('flatlayWrap').style.display = 'block';

  const vibes = [...new Set(outfit.flatMap(i => i.vibes))];
  document.getElementById('ovlbl').textContent = vibes.slice(0,2).join(' · ');

  renderOutfitPieces();
  renderFlatLay();
}

function renderOutfitPieces() {
  document.getElementById('oitems').innerHTML = currentOutfit.map((item, idx) => `
    <div class="opiece" id="piece-${idx}">
      <div class="pi">
        ${item.image_data
          ? `<img src="${item.image_data}" alt="${item.name}">`
          : `<span style="font-size:38px;opacity:0.3">${CAT_EMOJI[item.category]||'👕'}</span>`}
      </div>
      <div class="pinfo">
        <div class="pc">${item.category}</div>
        <div class="pn">${item.name}</div>
      </div>
      <button class="rrbtn" onclick="rerollPiece(${idx},'${item.category}')">↺</button>
    </div>
  `).join('');
}

function rerollPiece(idx, cat) {
  const pool = clothes.filter(c => c.category === cat && !c.in_laundry && c.id !== currentOutfit[idx].id);
  if (!pool.length) { showToast('No other items in this category'); return; }
  currentOutfit[idx] = pool[Math.floor(Math.random() * pool.length)];
  const item = currentOutfit[idx];
  const el = document.getElementById('piece-' + idx);
  el.querySelector('.pi').innerHTML = item.image_data
    ? `<img src="${item.image_data}" alt="${item.name}">`
    : `<span style="font-size:38px;opacity:0.3">${CAT_EMOJI[item.category]||'👕'}</span>`;
  el.querySelector('.pn').textContent = item.name;
  renderFlatLay();
}

function renderFlatLay() {
  document.getElementById('flatlayCanvas').innerHTML = currentOutfit.map(item => {
    const [w, h] = FL_SIZES[item.category] || [120, 140];
    return `
      <div class="fl-item">
        <div class="fl-card" style="width:${w}px">
          ${item.image_data
            ? `<img src="${item.image_data}" style="width:${w}px;height:${h}px" alt="${item.name}">`
            : `<div class="fl-emoji" style="width:${w}px;height:${h}px;font-size:${Math.round(h*0.4)}px">${CAT_EMOJI[item.category]||'👕'}</div>`}
        </div>
        <div class="fl-lbl">${item.category}</div>
      </div>
    `;
  }).join('');
}

async function saveOutfit() {
  if (!currentOutfit.length) return;
  const vibes = [...new Set(currentOutfit.flatMap(i => i.vibes))];
  const result = await api('/api/looks', 'POST', {
    label: vibes.slice(0,2).join(' & ') || 'My Look',
    item_ids: currentOutfit.map(i => i.id)
  });
  if (result.success) { showToast('Look saved!'); loadSaved(); }
}

// ── SAVED LOOKS ───────────────────────────────────────────────
async function loadSaved() {
  const looks = await api('/api/looks');
  const container = document.getElementById('slooks');
  const empty = document.getElementById('sempty');
  document.getElementById('sbadge').textContent = looks.length;
  document.getElementById('outfitCount').textContent = looks.length + ' looks';

  if (!looks.length) { container.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';

  container.innerHTML = looks.map(look => `
    <div class="slook">
      <div class="slhdr">
        <div>
          <div class="sltitle">${look.label}</div>
          <div class="slmeta">${look.created_at.split('T')[0]} · ${look.items.length} pieces</div>
        </div>
        <button class="delbtn" onclick="deleteLook(${look.id})">Remove</button>
      </div>
      <div class="slitems">
        ${look.items.map(item => `
          <div class="smini">
            <div class="smi">
              ${item.image_data
                ? `<img src="${item.image_data}" alt="${item.name}">`
                : `<span style="font-size:26px;opacity:0.3">${CAT_EMOJI[item.category]||'👕'}</span>`}
            </div>
            <div class="sml">${item.name}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}

async function deleteLook(id) {
  await api(`/api/looks/${id}`, 'DELETE');
  loadSaved();
}

// ── AI STYLIST ────────────────────────────────────────────────
function setupStylist() {
  document.getElementById('sendBtn').addEventListener('click', sendMessage);
  document.getElementById('chatInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') sendMessage();
  });
}

function setPrompt(el) {
  document.getElementById('chatInput').value = el.textContent;
  document.getElementById('chatInput').focus();
}

async function sendMessage() {
  const input = document.getElementById('chatInput');
  const question = input.value.trim();
  if (!question) return;
  addChatMsg(question, 'user');
  input.value = '';
  const loadingEl = addChatMsg('Thinking...', 'loading');
  const closet_summary = clothes.map(c =>
    `${c.name} (${c.category}${c.color ? ', ' + c.color : ''}${c.vibes.length ? ', ' + c.vibes.join('/') : ''})`
  ).join(', ') || 'No items yet';
  try {
    const result = await api('/api/stylist', 'POST', { question, closet_summary });
    loadingEl.remove();
    addChatMsg(result.reply || result.error, result.reply ? 'ai' : 'loading');
  } catch (e) {
    loadingEl.remove();
    addChatMsg('Could not reach Ollama. Make sure it is running with: ollama serve', 'loading');
  }
}

function addChatMsg(text, type) {
  const box = document.getElementById('chatBox');
  const el = document.createElement('div');
  el.className = `chat-msg ${type}`;
  el.textContent = text;
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
  return el;
}

// ── VIRTUAL TRY-ON ────────────────────────────────────────────
function setupTryOn() {
  document.getElementById('personPanel').addEventListener('click', () => {
    document.getElementById('personInput').click();
  });
  document.getElementById('personInput').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      personImgData = ev.target.result;
      const panel = document.getElementById('personPanel');
      panel.classList.add('has-img');
      panel.innerHTML = `<img src="${personImgData}" alt="Your photo">`;
    };
    reader.readAsDataURL(file);
  });
  document.getElementById('tryonBtn').addEventListener('click', runTryOn);
  document.getElementById('clearTryonBtn').addEventListener('click', clearTryOn);
}

function renderTryOnPicker() {
  const picker = document.getElementById('tryonPicker');
  if (!clothes.length) {
    picker.innerHTML = '<p style="font-size:12px;color:var(--muted)">No clothes in your closet yet.</p>';
    return;
  }
  picker.innerHTML = clothes.map(item => `
    <div class="picker-item ${selectedGarmentId === item.id ? 'sel' : ''}" onclick="selectGarment(${item.id}, this)">
      <div class="pi-img">
        ${item.image_data
          ? `<img src="${item.image_data}" alt="${item.name}">`
          : `<span style="font-size:22px;opacity:0.3">${CAT_EMOJI[item.category]||'👕'}</span>`}
      </div>
      <div class="pi-name">${item.name}</div>
    </div>
  `).join('');
}

function selectGarment(id, el) {
  selectedGarmentId = id;
  document.querySelectorAll('.picker-item').forEach(p => p.classList.remove('sel'));
  el.classList.add('sel');
  const item = clothes.find(c => c.id === id);
  const panel = document.getElementById('garmentPanel');
  panel.classList.add('has-img');
  panel.innerHTML = item.image_data
    ? `<img src="${item.image_data}" alt="${item.name}">`
    : `<div style="padding:20px;text-align:center"><div style="font-size:28px">${CAT_EMOJI[item.category]||'👗'}</div><div style="font-size:11px;color:var(--muted);margin-top:6px">${item.name}</div></div>`;
}

async function runTryOn() {
  if (!personImgData) { showToast('Please upload your photo first'); return; }
  if (!selectedGarmentId) { showToast('Please select a garment'); return; }

  document.getElementById('tryonResult').style.display = 'none';
  document.getElementById('tryonLoading').style.display = 'flex';

  const formData = new FormData();
  const res = await fetch(personImgData);
  const blob = await res.blob();
  formData.append('person', blob, 'person.jpg');
  formData.append('garment_id', selectedGarmentId);

  try {
    const result = await fetch('/api/tryon', { method: 'POST', body: formData }).then(r => r.json());
    document.getElementById('tryonLoading').style.display = 'none';
    if (result.result_url) {
      document.getElementById('tryonResultImg').src = result.result_url;
      document.getElementById('tryonDownload').href = result.result_url;
      document.getElementById('tryonResult').style.display = 'block';
      showToast('Try-on complete!');
    } else {
      showToast('Error: ' + (result.error || 'Something went wrong'));
    }
  } catch (err) {
    document.getElementById('tryonLoading').style.display = 'none';
    showToast('Request failed — check your connection');
  }
}

function clearTryOn() {
  personImgData = null;
  selectedGarmentId = null;
  const pp = document.getElementById('personPanel');
  pp.classList.remove('has-img');
  pp.innerHTML = `<div class="tp-icon">🧍</div><div class="tp-lbl">Your Photo</div><div class="tp-sub">Tap to upload</div>`;
  const gp = document.getElementById('garmentPanel');
  gp.classList.remove('has-img');
  gp.innerHTML = `<div class="tp-icon">👗</div><div class="tp-lbl">Garment</div><div class="tp-sub">Select from closet below</div>`;
  document.getElementById('tryonResult').style.display = 'none';
  document.querySelectorAll('.picker-item').forEach(p => p.classList.remove('sel'));
}

// ── TOAST ─────────────────────────────────────────────────────
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 2400);
}
