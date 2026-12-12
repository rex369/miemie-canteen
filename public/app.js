/* 咩咩食堂 - 前端交互（999道菜版） */
(function () {
  'use strict';

  const state = {
    recipes: [],
    cart: new Map(),
    categories: [],
    activeCategory: 'all',
    search: '',
    page: 1,
    pageSize: 24,
    ratings: {},      // dishId -> { count, average }
    clientId: ''      // 本客人标识（浏览器本地生成）
  };

  // 生成本地客人标识
  try {
    state.clientId = localStorage.getItem('miemie_client_id') || '';
    if (!state.clientId) {
      state.clientId = 'C' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      localStorage.setItem('miemie_client_id', state.clientId);
    }
  } catch (e) { state.clientId = 'anonymous'; }

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  const CAT_ICONS = {
    eggplant: '🍆', 'salted-egg': '🥚', 'bitter-melon': '🥒', 'preserved-egg': '🥚',
    'fish-head': '🐟', sichuan: '🌶️', cantonese: '🥢', hunan: '🔥', shandong: '🍲',
    zhejiang: '🐠', homestyle: '🏠', vegetarian: '🥬', meat: '🥩', seafood: '🦐',
    soup: '🍜', 'cold-dish': '🥗', staple: '🍚', dessert: '🍰', breakfast: '🌅'
  };
  const EGGPLANT_EMOJIS = ['🍆', '🥘', '🍲', '🥗', '🍳', '🌶️', '🧄', '🔥'];
  const OTHER_EMOJIS = ['🍖', '🍗', '🐟', '🥩', '🍚', '🍜', '🥟', '🍤', '🥘', '🍲'];

  function emojiFor(recipe, index) {
    if (recipe.category === 'eggplant') return EGGPLANT_EMOJIS[index % EGGPLANT_EMOJIS.length];
    return OTHER_EMOJIS[index % OTHER_EMOJIS.length];
  }
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  const STAR_PATH = 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3 1.2-6.9-5-4.9 6.9-1z';
  function starSVG(cls) { return `<svg class="star ${cls}" viewBox="0 0 24 24" fill="currentColor"><path d="${STAR_PATH}"/></svg>`; }

  // 展示用星级：平均分 + 打分次数
  function starsHTML(dishId) {
    const info = state.ratings[dishId] || { count: 0, average: 0 };
    const r = Number(info.average) || 0, count = info.count || 0;
    if (count === 0) return '<span class="rating-empty">☆ 暂无评分</span>';
    let html = '';
    for (let i = 1; i <= 5; i++) {
      if (r >= i - 0.25) html += starSVG('filled');
      else html += starSVG('');
    }
    return `<span class="stars">${html}</span><span class="rating-num">${r.toFixed(1)}</span><span class="rating-count">(${count}人)</span>`;
  }

  window.imgFallback = function (img, emoji) {
    img.onerror = null; img.style.display = 'none';
    const parent = img.parentNode;
    if (parent) {
      parent.classList.add('no-img');
      if (!parent.querySelector('.food-emoji')) {
        const span = document.createElement('span'); span.className = 'food-emoji'; span.textContent = emoji;
        parent.appendChild(span);
      }
    }
  };

  async function loadRecipes() {
    try {
      const res = await fetch('/api/recipes');
      const data = await res.json();
      if (!data.ok) throw new Error('加载失败');
      state.recipes = data.recipes;
      buildCategories(); renderSidebar(); renderGrid(true);
    } catch (e) {
      $('#recipeGrid').innerHTML = '<p class="loading-state">菜谱加载失败，请刷新重试</p>';
    }
  }

  function buildCategories() {
    const map = new Map();
    state.recipes.forEach((r) => {
      const key = r.category, name = r.categoryName || '其他';
      if (!map.has(key)) map.set(key, { key, name, count: 0 });
      map.get(key).count++;
    });
    const priority = { eggplant: 0, staple: 1 };
    state.categories = Array.from(map.values()).sort((a, b) => {
      const pa = priority[a.key] !== undefined ? priority[a.key] : 99;
      const pb = priority[b.key] !== undefined ? priority[b.key] : 99;
      if (pa !== pb) return pa - pb;
      return b.count - a.count;
    });
  }

  async function loadRatings() {
    try {
      const res = await fetch('/api/ratings'); const data = await res.json();
      if (data.ok) { state.ratings = data.ratings || {}; renderGrid(false); }
    } catch (e) {}
  }

  async function loadStats() {
    try {
      const res = await fetch('/api/stats'); const data = await res.json();
      if (!data.ok) return;
      $('#statRecipes').textContent = data.summary.recipeCount;
      $('#statEggplant').textContent = data.summary.eggplantCount;
      $('#statOrders').textContent = data.stats.totalSubmissions;
    } catch (e) {}
  }

  function renderSidebar() {
    const total = state.recipes.length;
    let html = `<button class="cat-item ${state.activeCategory === 'all' ? 'active' : ''}" data-cat="all"><span class="cat-icon">🍽️</span><span class="cat-name">全部菜谱</span><span class="cat-num">${total}</span></button>`;
    html += state.categories.map((c) => `
      <button class="cat-item category-${c.key} ${state.activeCategory === c.key ? 'active' : ''}" data-cat="${c.key}">
        <span class="cat-icon">${CAT_ICONS[c.key] || '🍲'}</span><span class="cat-name">${escapeHtml(c.name)}</span><span class="cat-num">${c.count}</span></button>`).join('');
    $('#sidebarList').innerHTML = html;
    $('#sidebarList').querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeCategory = btn.dataset.cat; state.page = 1;
        renderSidebar(); renderGrid(true); closeSidebar();
      });
    });
  }

  function filteredRecipes() {
    return state.recipes.filter((r) => {
      const catOk = state.activeCategory === 'all' || r.category === state.activeCategory;
      const q = state.search.toLowerCase();
      const searchOk = !q || r.name.toLowerCase().includes(q) || (r.cuisine || '').toLowerCase().includes(q) || (r.tags || []).some((t) => t.toLowerCase().includes(q));
      return catOk && searchOk;
    });
  }

  function renderGrid(reset) {
    if (reset) state.page = 1;
    const list = filteredRecipes();
    const title = state.activeCategory === 'all' ? '全部菜谱' : (state.categories.find((c) => c.key === state.activeCategory) || {}).name || '菜谱';
    $('#categoryTitle').textContent = state.search ? `搜索「${state.search}」` : title;
    $('#categoryCount').textContent = `${list.length} 道菜`;
    const shown = list.slice(0, state.page * state.pageSize);
    const grid = $('#recipeGrid');
    if (shown.length === 0) {
      grid.innerHTML = '<p class="loading-state">没有找到相关菜品，换个关键词试试～</p>';
      $('#loadMoreWrap').style.display = 'none'; return;
    }
    grid.innerHTML = shown.map((r, i) => cardHTML(r, i)).join('');
    const more = shown.length < list.length;
    $('#loadMoreWrap').style.display = more ? 'block' : 'none';
    $('#loadMoreText').textContent = `已显示 ${shown.length} / ${list.length} 道`;
    $('#loadMoreBtn').style.display = more ? 'inline-flex' : 'none';
  }

  function cardHTML(r, i) {
    const added = state.cart.has(r.id);
    const media = r.image
      ? `<div class="card-media"><img src="${r.image}" alt="${escapeHtml(r.name)}" loading="lazy" onerror="imgFallback(this,'${emojiFor(r, i)}')" /><span class="card-tag">${escapeHtml(r.categoryName || r.cuisine)}</span></div>`
      : `<div class="card-media no-img"><span class="card-tag">${escapeHtml(r.categoryName || r.cuisine)}</span><span class="food-emoji">${emojiFor(r, i)}</span></div>`;
    return `
      <article class="recipe-card ${r.category === 'eggplant' ? 'eggplant-card' : ''}" style="animation-delay:${Math.min(i, 12) * 0.03}s" data-id="${r.id}">
        ${media}
        <div class="card-body">
          <div class="card-title-row"><h3 class="card-title">${escapeHtml(r.name)}</h3></div>
          <div class="card-meta">${starsHTML(r.id)}<span>${escapeHtml(r.time || '')}</span></div>
          <p class="card-desc">${escapeHtml(r.description || '')}</p>
          <div class="card-actions">
            <button class="add-btn ${added ? 'added' : ''}" data-action="add" data-id="${r.id}">${added ? '✓ 已加入' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg> 加入菜单'}</button>
            <button class="detail-btn" data-action="detail" data-id="${r.id}" aria-label="查看做法"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2z"/></svg></button>
          </div>
        </div>
      </article>`;
  }

  document.addEventListener('click', (e) => {
    const addBtn = e.target.closest('[data-action="add"]');
    if (addBtn) { e.stopPropagation(); toggleCart(addBtn.dataset.id); return; }
    const detailBtn = e.target.closest('[data-action="detail"]');
    if (detailBtn) { e.stopPropagation(); openModal(detailBtn.dataset.id); return; }
    const card = e.target.closest('.recipe-card');
    if (card) openModal(card.dataset.id);
  });

  let searchTimer;
  function applySearch(value, sync) {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = value.trim(); state.page = 1;
      if (sync) {
        const tool = $('#searchInput'), hero = $('#heroSearchInput');
        if (tool && tool.value !== value) tool.value = value;
        if (hero && hero.value !== value) hero.value = value;
      }
      renderGrid(true);
    }, 180);
  }
  $('#searchInput').addEventListener('input', (e) => applySearch(e.target.value, true));
  $('#heroSearchInput').addEventListener('input', (e) => applySearch(e.target.value, true));
  function scrollToMenu() { const el = $('#menu'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  $('#heroSearchBtn').addEventListener('click', scrollToMenu);
  $('#heroSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') scrollToMenu(); });
  $$('.hero-hot button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kw = btn.dataset.hot;
      $('#heroSearchInput').value = kw; $('#searchInput').value = kw;
      applySearch(kw, false);
      scrollToMenu();
    });
  });
  $('#loadMoreBtn').addEventListener('click', () => { state.page++; renderGrid(false); });

  function toggleCart(id) {
    if (state.cart.has(id)) { state.cart.delete(id); toast('已从菜单移除'); }
    else { const r = state.recipes.find((x) => x.id === id); if (r) { state.cart.set(id, r); toast(`已加入「${r.name}」`); } }
    renderCart(); renderGrid(false);
  }

  function renderCart() {
    const count = state.cart.size;
    $('#cartCount').textContent = count; $('#fabCount').textContent = count;
    const body = $('#cartBody'), foot = $('#drawerFoot'), sub = $('#drawerSub');
    if (count === 0) {
      sub.textContent = '还没选菜哦';
      body.innerHTML = '<div class="empty-cart"><div class="empty-illustration">🍽️</div><p>菜单还是空的</p><span>去挑几道喜欢的菜吧</span><button class="btn btn-ghost small" id="goPick">去逛逛</button></div>';
      foot.style.display = 'none';
      $('#goPick').addEventListener('click', () => closeDrawer());
      return;
    }
    sub.textContent = `已选 ${count} 道菜`;
    body.innerHTML = Array.from(state.cart.values()).map((r) => {
      const thumb = r.image ? `<div class="cart-item-thumb"><img src="${r.image}" alt="" /></div>` : `<div class="cart-item-thumb">${emojiFor(r, 0)}</div>`;
      return `<div class="cart-item">${thumb}<div class="cart-item-info"><div class="cart-item-name">${escapeHtml(r.name)}</div><div class="cart-item-cuisine">${escapeHtml(r.categoryName || r.cuisine)} · ${escapeHtml(r.time || '')}</div></div><button class="cart-item-remove" data-remove="${r.id}" aria-label="移除"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 6L6 18M6 6l12 12"/></svg></button></div>`;
    }).join('');
    foot.style.display = 'block';
    body.querySelectorAll('[data-remove]').forEach((btn) => btn.addEventListener('click', () => toggleCart(btn.dataset.remove)));
  }

  function openDrawer() { $('#cartDrawer').classList.add('show'); $('#drawerOverlay').classList.add('show'); }
  function closeDrawer() { $('#cartDrawer').classList.remove('show'); $('#drawerOverlay').classList.remove('show'); }
  $('#cartToggle').addEventListener('click', openDrawer);
  $('#fabCart').addEventListener('click', openDrawer);
  $('#cartClose').addEventListener('click', closeDrawer);
  $('#drawerOverlay').addEventListener('click', () => { closeDrawer(); closeModal(); });

  function openSidebar() { $('#sidebar').classList.add('show'); $('#sidebarOverlay').classList.add('show'); }
  function closeSidebar() { $('#sidebar').classList.remove('show'); $('#sidebarOverlay').classList.remove('show'); }
  $('#mobileFilterBtn').addEventListener('click', openSidebar);
  $('#sidebarClose').addEventListener('click', closeSidebar);
  $('#sidebarOverlay').addEventListener('click', closeSidebar);

  function openModal(id) {
    const r = state.recipes.find((x) => x.id === id); if (!r) return;
    const media = r.image ? `<div class="modal-media"><img src="${r.image}" alt="${escapeHtml(r.name)}" /></div>` : `<div class="modal-media">${emojiFor(r, 0)}</div>`;
    const added = state.cart.has(r.id);
    $('#modalContent').innerHTML = `
      ${media}
      <div class="modal-content">
        <div class="modal-cuisine">${escapeHtml(r.categoryName || '')} · ${escapeHtml(r.cuisine || '')} · ${(r.tags || []).map(escapeHtml).join(' / ')}</div>
        <h2 class="modal-title">${escapeHtml(r.name)}</h2>
        <div class="modal-rating" id="modalRatingBox">${ratingBoxHTML(r.id)}</div>
        <p class="modal-desc">${escapeHtml(r.description || '')}</p>
        <div class="modal-info"><div><strong>难度 </strong><span>${escapeHtml(r.difficulty || '')}</span></div><div><strong>用时 </strong><span>${escapeHtml(r.time || '')}</span></div><div><strong>分类 </strong><span>${escapeHtml(r.categoryName || '')}</span></div></div>
        <div class="modal-block"><h4>准备食材</h4><div class="ingredient-list">${(r.ingredients || []).map((x) => `<span>${escapeHtml(x)}</span>`).join('')}</div></div>
        <div class="modal-block"><h4>做法步骤</h4><ol class="step-list">${(r.steps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol></div>
        <button class="btn btn-primary modal-add" data-action="add" data-id="${r.id}">${added ? '✓ 已在菜单中（点击移除）' : '＋ 加入我的菜单'}</button>
      </div>`;
    bindRatingStars(r.id);
    $('#recipeModal').classList.add('show'); $('#modalOverlay').classList.add('show');
  }

  // 弹窗内的评分区：平均分/次数 + 可点击打分
  function ratingBoxHTML(dishId) {
    const info = state.ratings[dishId] || { count: 0, average: 0 };
    const avg = Number(info.average) || 0, count = info.count || 0;
    let stars = '';
    for (let i = 1; i <= 5; i++) stars += `<button class="rate-star" data-score="${i}" title="${i}星">${starSVG(avg >= i - 0.25 ? 'filled' : '')}</button>`;
    return `
      <div class="rating-summary">
        <span class="rating-big">${count ? avg.toFixed(1) : '—'}</span>
        <div class="rating-summary-text">
          <div class="stars-static">${count ? Array.from({length:5}, (_,i) => starSVG(avg >= i+0.75 ? 'filled' : (avg >= i+0.25 ? 'half' : ''))).join('') : Array.from({length:5}, () => starSVG('')).join('')}</div>
          <span class="rating-count-text">${count ? `${count} 位客人打分` : '还没有客人打分'}</span>
        </div>
      </div>
      <div class="rate-action"><span>你来打分：</span><div class="rate-stars">${stars}</div></div>`;
  }

  function bindRatingStars(dishId) {
    const box = $('#modalRatingBox'); if (!box) return;
    box.querySelectorAll('.rate-star').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const score = Number(btn.dataset.score);
        try {
          const res = await fetch('/api/ratings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dishId, score, clientId: state.clientId }) });
          const data = await res.json();
          if (!data.ok) throw new Error(data.error || '评分失败');
          state.ratings[dishId] = { count: data.count, average: data.average };
          const rb = $('#modalRatingBox'); if (rb) rb.innerHTML = ratingBoxHTML(dishId);
          bindRatingStars(dishId);
          renderGrid(false);
          toast(`已打出 ${score} 星，感谢你的评分！`);
        } catch (err) { toast('评分失败：' + err.message); }
      });
    });
  }
  function closeModal() { $('#recipeModal').classList.remove('show'); $('#modalOverlay').classList.remove('show'); }
  $('#modalClose').addEventListener('click', closeModal);
  $('#modalOverlay').addEventListener('click', closeModal);

  $('#submitForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.cart.size === 0) { toast('请先选择菜品'); return; }
    const btn = $('#submitBtn'), original = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = '提交中…';
    try {
      const res = await fetch('/api/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: $('#dinerName').value.trim() || '匿名食客', note: $('#dinerNote').value.trim(), items: Array.from(state.cart.keys()) }) });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || '提交失败');
      state.cart.clear(); renderCart(); renderGrid(false); closeDrawer();
      $('#dinerName').value = ''; $('#dinerNote').value = '';
      toast('菜单提交成功！已记入统计 🎉'); loadStats();
    } catch (err) { toast('提交失败：' + err.message); }
    finally { btn.disabled = false; btn.innerHTML = original; }
  });

  async function loadMessages() {
    try {
      const res = await fetch('/api/messages'); const data = await res.json();
      if (!data.ok) return;
      const box = $('#messageList');
      if (!data.messages.length) { box.innerHTML = '<div class="empty-panel">还没有留言，来抢第一条吧～</div>'; return; }
      box.innerHTML = data.messages.map((m) => `
        <div class="message-card">
          <div class="message-card-head"><div class="message-avatar">${escapeHtml((m.name || '匿')[0])}</div><span class="message-author">${escapeHtml(m.name)}</span><span class="message-time">${fmtTime(m.createdAt)}</span></div>
          <div class="message-text">${escapeHtml(m.content)}</div>
        </div>`).join('');
    } catch (e) {}
  }
  function fmtTime(iso) { const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`; }

  $('#messageForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = $('#msgContent').value.trim();
    if (!content) { toast('留言内容不能为空'); return; }
    const btn = $('#msgSubmit'), original = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = '发表中…';
    try {
      const res = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: $('#msgName').value.trim() || '匿名食客', content }) });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || '发表失败');
      $('#msgContent').value = ''; $('#msgName').value = '';
      toast('留言发表成功！'); loadMessages();
    } catch (err) { toast('发表失败：' + err.message); }
    finally { btn.disabled = false; btn.innerHTML = original; }
  });

  window.addEventListener('scroll', () => $('#nav').classList.toggle('scrolled', window.scrollY > 10));

  loadRecipes().then(loadRatings); loadStats(); loadMessages();
})();
