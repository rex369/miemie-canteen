/* 咩咩食堂 - 前端交互 */
(function () {
  'use strict';

  const state = {
    recipes: [],
    cart: new Map(), // id -> recipe
    activeEggFilter: 'all',
    activeOtherFilter: 'all'
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const EGGPLANT_EMOJIS = ['🍆', '🥘', '🍲', '🥗', '🍳', '🌶️', '🧄', '🔥'];
  const OTHER_EMOJIS = ['🍖', '🍗', '🐟', '🥩', '🍚', '🍜', '🥟', '🍤', '🥘', '🍲'];

  function emojiFor(recipe, index) {
    if (recipe.category === 'eggplant') return EGGPLANT_EMOJIS[index % EGGPLANT_EMOJIS.length];
    return OTHER_EMOJIS[index % OTHER_EMOJIS.length];
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // 图片加载失败时用 emoji 兜底
  window.imgFallback = function (img, emoji) {
    img.onerror = null;
    img.style.display = 'none';
    const parent = img.parentNode;
    if (parent) {
      parent.classList.add('no-img');
      if (!parent.querySelector('.food-emoji')) {
        const span = document.createElement('span');
        span.className = 'food-emoji';
        span.textContent = emoji;
        parent.appendChild(span);
      }
    }
  };

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ---------- 数据加载 ----------
  async function loadRecipes() {
    try {
      const res = await fetch('/api/recipes');
      const data = await res.json();
      if (!data.ok) throw new Error('加载失败');
      state.recipes = data.recipes;
      renderAll();
    } catch (e) {
      $('#eggplantGrid').innerHTML = '<p class="loading-state">菜谱加载失败，请刷新重试</p>';
      $('#otherGrid').innerHTML = '<p class="loading-state">菜谱加载失败，请刷新重试</p>';
    }
  }

  async function loadStats() {
    try {
      const res = await fetch('/api/stats');
      const data = await res.json();
      if (!data.ok) return;
      $('#statRecipes').textContent = data.summary.recipeCount;
      $('#statEggplant').textContent = data.summary.eggplantCount;
      $('#statOrders').textContent = data.stats.totalSubmissions;
      $('#eggCountText').textContent = data.summary.eggplantCount;
    } catch (e) {}
  }

  // ---------- 渲染 ----------
  function renderAll() {
    renderGrid('#eggplantGrid', 'eggplant', state.activeEggFilter);
    renderGrid('#otherGrid', 'other', state.activeOtherFilter);
  }

  function matchFilter(recipe, filter) {
    if (filter === 'all') return true;
    const hay = [recipe.cuisine, ...(recipe.tags || [])].join(' ');
    return hay.includes(filter);
  }

  function renderGrid(selector, category, filter) {
    const grid = $(selector);
    const list = state.recipes
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.category === category && matchFilter(r, filter));

    if (list.length === 0) {
      grid.innerHTML = '<p class="loading-state">这一类还没有菜谱哦</p>';
      return;
    }

    grid.innerHTML = list
      .map(({ r, i }, idx) => {
        const added = state.cart.has(r.id);
        const media = r.image
          ? `<div class="card-media"><img src="${r.image}" alt="${escapeHtml(r.name)}" loading="lazy" onerror="imgFallback(this,'${emojiFor(r, i)}')" /><span class="card-tag">${escapeHtml(r.cuisine)}</span></div>`
          : `<div class="card-media no-img"><span class="card-tag">${escapeHtml(r.cuisine)}</span><span class="food-emoji">${emojiFor(r, i)}</span></div>`;
        return `
          <article class="recipe-card ${category === 'eggplant' ? 'eggplant-card' : ''}" style="animation-delay:${idx * 0.04}s" data-id="${r.id}">
            ${media}
            <div class="card-body">
              <div class="card-title-row"><h3 class="card-title">${escapeHtml(r.name)}</h3></div>
              <div class="card-meta">
                <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" style="width:13px;height:13px"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${escapeHtml(r.time)}</span>
                <span>${escapeHtml(r.difficulty)}</span>
              </div>
              <p class="card-desc">${escapeHtml(r.description)}</p>
              <div class="card-actions">
                <button class="add-btn ${added ? 'added' : ''}" data-action="add" data-id="${r.id}">
                  ${added ? '✓ 已加入' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg> 加入菜单'}
                </button>
                <button class="detail-btn" data-action="detail" data-id="${r.id}" aria-label="查看做法">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2z"/></svg>
                </button>
              </div>
            </div>
          </article>`;
      })
      .join('');
  }

  // ---------- 事件委托 ----------
  document.addEventListener('click', (e) => {
    const addBtn = e.target.closest('[data-action="add"]');
    if (addBtn) {
      e.stopPropagation();
      toggleCart(addBtn.dataset.id);
      return;
    }
    const detailBtn = e.target.closest('[data-action="detail"]');
    if (detailBtn) {
      e.stopPropagation();
      openModal(detailBtn.dataset.id);
      return;
    }
    const card = e.target.closest('.recipe-card');
    if (card) {
      openModal(card.dataset.id);
    }
  });

  // ---------- 筛选 ----------
  function setupFilters(containerSel, category, key) {
    const bar = $(containerSel);
    bar.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      $$(`${containerSel} .chip`).forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state[key] = chip.dataset.filter;
      renderGrid(category === 'eggplant' ? '#eggplantGrid' : '#otherGrid', category, state[key]);
    });
  }

  // ---------- 菜单篮 ----------
  function toggleCart(id) {
    if (state.cart.has(id)) {
      state.cart.delete(id);
      toast('已从菜单移除');
    } else {
      const r = state.recipes.find((x) => x.id === id);
      if (r) { state.cart.set(id, r); toast(`已加入「${r.name}」`); }
    }
    renderCart();
    renderAll();
  }

  function renderCart() {
    const count = state.cart.size;
    $('#cartCount').textContent = count;
    $('#fabCount').textContent = count;
    const body = $('#cartBody');
    const foot = $('#drawerFoot');
    const sub = $('#drawerSub');

    if (count === 0) {
      sub.textContent = '还没选菜哦';
      body.innerHTML = `
        <div class="empty-cart">
          <div class="empty-illustration">🍽️</div>
          <p>菜单还是空的</p>
          <span>去挑几道喜欢的菜吧</span>
          <button class="btn btn-ghost small" id="goPick">去逛逛</button>
        </div>`;
      foot.style.display = 'none';
      $('#goPick').addEventListener('click', () => closeDrawer());
      return;
    }

    sub.textContent = `已选 ${count} 道菜`;
    body.innerHTML = Array.from(state.cart.values())
      .map((r) => {
        const thumb = r.image
          ? `<div class="cart-item-thumb"><img src="${r.image}" alt="" /></div>`
          : `<div class="cart-item-thumb">${emojiFor(r, 0)}</div>`;
        return `
          <div class="cart-item">
            ${thumb}
            <div class="cart-item-info">
              <div class="cart-item-name">${escapeHtml(r.name)}</div>
              <div class="cart-item-cuisine">${escapeHtml(r.cuisine)} · ${escapeHtml(r.time)}</div>
            </div>
            <button class="cart-item-remove" data-remove="${r.id}" aria-label="移除">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          </div>`;
      })
      .join('');
    foot.style.display = 'block';
    body.querySelectorAll('[data-remove]').forEach((btn) => {
      btn.addEventListener('click', () => toggleCart(btn.dataset.remove));
    });
  }

  // ---------- 抽屉 ----------
  function openDrawer() { $('#cartDrawer').classList.add('show'); $('#drawerOverlay').classList.add('show'); }
  function closeDrawer() { $('#cartDrawer').classList.remove('show'); $('#drawerOverlay').classList.remove('show'); }

  $('#cartToggle').addEventListener('click', openDrawer);
  $('#fabCart').addEventListener('click', openDrawer);
  $('#cartClose').addEventListener('click', closeDrawer);
  $('#drawerOverlay').addEventListener('click', () => { closeDrawer(); closeModal(); });

  // ---------- 详情弹窗 ----------
  function openModal(id) {
    const r = state.recipes.find((x) => x.id === id);
    if (!r) return;
    const media = r.image
      ? `<div class="modal-media"><img src="${r.image}" alt="${escapeHtml(r.name)}" /></div>`
      : `<div class="modal-media">${emojiFor(r, 0)}</div>`;
    const added = state.cart.has(r.id);
    $('#modalContent').innerHTML = `
      ${media}
      <div class="modal-content">
        <div class="modal-cuisine">${escapeHtml(r.cuisine)} · ${(r.tags || []).map(escapeHtml).join(' / ')}</div>
        <h2 class="modal-title">${escapeHtml(r.name)}</h2>
        <p class="modal-desc">${escapeHtml(r.description)}</p>
        <div class="modal-info">
          <div><strong>难度 </strong><span>${escapeHtml(r.difficulty)}</span></div>
          <div><strong>用时 </strong><span>${escapeHtml(r.time)}</span></div>
          <div><strong>分类 </strong><span>${r.category === 'eggplant' ? '茄子专区' : '家常菜'}</span></div>
        </div>
        <div class="modal-block">
          <h4>准备食材</h4>
          <div class="ingredient-list">${(r.ingredients || []).map((x) => `<span>${escapeHtml(x)}</span>`).join('')}</div>
        </div>
        <div class="modal-block">
          <h4>做法步骤</h4>
          <ol class="step-list">${(r.steps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
        </div>
        <button class="btn btn-primary modal-add" data-action="add" data-id="${r.id}">
          ${added ? '✓ 已在菜单中（点击移除）' : '＋ 加入我的菜单'}
        </button>
      </div>`;
    $('#recipeModal').classList.add('show');
    $('#modalOverlay').classList.add('show');
  }
  function closeModal() { $('#recipeModal').classList.remove('show'); $('#modalOverlay').classList.remove('show'); }
  $('#modalClose').addEventListener('click', closeModal);
  $('#modalOverlay').addEventListener('click', closeModal);

  // ---------- 提交 ----------
  $('#submitForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.cart.size === 0) { toast('请先选择菜品'); return; }
    const btn = $('#submitBtn');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '提交中…';
    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: $('#dinerName').value.trim() || '匿名食客',
          note: $('#dinerNote').value.trim(),
          items: Array.from(state.cart.keys())
        })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || '提交失败');
      state.cart.clear();
      renderCart();
      renderAll();
      closeDrawer();
      $('#dinerName').value = '';
      $('#dinerNote').value = '';
      toast('菜单提交成功！已记入统计 🎉');
      loadStats();
    } catch (err) {
      toast('提交失败：' + err.message);
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  });

  // ---------- 导航滚动 ----------
  window.addEventListener('scroll', () => {
    $('#nav').classList.toggle('scrolled', window.scrollY > 10);
  });

  // ---------- 初始化 ----------
  setupFilters('#eggplantFilters', 'eggplant', 'activeEggFilter');
  setupFilters('#otherFilters', 'other', 'activeOtherFilter');
  loadRecipes();
  loadStats();
})();
