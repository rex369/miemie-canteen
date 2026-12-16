/* 咩咩食堂 - 统计后台 */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  let allRecipes = [];

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function fmtTime(iso) {
    const d = new Date(iso);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  async function loadRecipes() {
    try {
      const res = await fetch('/api/recipes');
      const data = await res.json();
      allRecipes = data.recipes || [];
      const sel = $('#adjustDish');
      const groups = { eggplant: '茄子专区', other: '家常菜' };
      Object.keys(groups).forEach((cat) => {
        const og = document.createElement('optgroup');
        og.label = groups[cat];
        allRecipes.filter((r) => r.category === cat).forEach((r) => {
          const opt = document.createElement('option');
          opt.value = r.id;
          opt.textContent = r.name;
          og.appendChild(opt);
        });
        sel.appendChild(og);
      });
    } catch (e) {}
  }

  async function loadDashboard() {
    try {
      const [statsRes, subsRes] = await Promise.all([
        fetch('/api/stats').then((r) => r.json()),
        fetch('/api/submissions?limit=50').then((r) => r.json())
      ]);
      if (!statsRes.ok || !subsRes.ok) throw new Error('加载失败');
      const s = statsRes.stats;
      renderMetrics(s, statsRes.summary);
      renderTopDishes(s.topDishes || []);
      renderDonut(s.categoryPopularity || {});
      renderDaily(s.dailyStats || {});
      renderSubmissions(subsRes.submissions || []);
      renderAdjustHistory(s.manualAdjustments || []);
    } catch (e) {
      toast('数据加载失败');
    }
  }

  function renderMetrics(s, summary) {
    $('#mSubmissions').textContent = s.totalSubmissions || 0;
    $('#mPicked').textContent = s.totalDishesPicked || 0;
    $('#mRecipes').textContent = summary ? summary.recipeCount : (allRecipes.length);
    $('#mEggplant').textContent = summary ? summary.eggplantCount : allRecipes.filter((r) => r.category === 'eggplant').length;
  }

  function renderTopDishes(list) {
    const box = $('#topDishes');
    $('#topDishCount').textContent = `Top ${Math.min(list.length, 10)}`;
    const top = list.slice(0, 10);
    if (top.length === 0) {
      box.innerHTML = '<div class="empty-panel">还没有数据，去前台点几道菜吧～</div>';
      return;
    }
    const max = top[0].count;
    box.innerHTML = top.map((d, i) => {
      const isOther = d.category === 'other';
      const thumb = d.image
        ? `<img class="rank-thumb" src="${d.image}" alt="" />`
        : `<div class="rank-thumb"></div>`;
      return `
        <div class="rank-item ${isOther ? 'is-other' : ''}">
          <div class="rank-num">${i + 1}</div>
          ${thumb}
          <div class="rank-info">
            <div class="rank-name">${escapeHtml(d.name)} <span class="rank-cat ${isOther ? 'other' : ''}">${isOther ? '家常' : '茄子'}</span></div>
            <div class="rank-bar-wrap"><div class="rank-bar" style="width:${Math.max(4, (d.count / max) * 100)}%"></div></div>
          </div>
          <div class="rank-count">${d.count}<small>次</small></div>
        </div>`;
    }).join('');
  }

  function renderDonut(cat) {
    const egg = cat.eggplant || 0;
    const other = cat.other || 0;
    const total = egg + other;
    $('#donutTotal').textContent = total;
    $('#legendEgg').textContent = `${egg} 道`;
    $('#legendOther').textContent = `${other} 道`;
    const eggDeg = total ? (egg / total) * 360 : 0;
    $('#donut').style.background = `conic-gradient(var(--purple) 0deg ${eggDeg}deg, var(--blue) ${eggDeg}deg 360deg)`;
  }

  function renderDaily(daily) {
    const box = $('#dailyChart');
    const entries = Object.entries(daily).sort((a, b) => a[0].localeCompare(b[0])).slice(-7);
    if (entries.length === 0) {
      box.innerHTML = '<div class="empty-panel">暂无数据</div>';
      return;
    }
    const max = Math.max(...entries.map((e) => e[1]), 1);
    box.innerHTML = entries.map(([date, count]) => `
      <div class="daily-bar-col">
        <span class="daily-bar-value">${count}</span>
        <div class="daily-bar" style="height:${Math.max(6, (count / max) * 110)}px"></div>
        <span class="daily-bar-label">${date.slice(5)}</span>
      </div>`).join('');
  }

  function renderSubmissions(list) {
    $('#recordCount').textContent = `${list.length} 条`;
    const body = $('#recordBody');
    if (list.length === 0) {
      body.innerHTML = '<tr><td colspan="6" class="empty-cell">暂无提交记录</td></tr>';
      return;
    }
    body.innerHTML = list.map((s) => `
      <tr>
        <td class="record-id">${escapeHtml(s.id)}</td>
        <td class="record-name">${escapeHtml(s.name)}</td>
        <td class="record-dishes">${(s.items || []).map((i) => escapeHtml(i.name)).join('、')}</td>
        <td>${s.itemCount}</td>
        <td class="record-note">${escapeHtml(s.note || '—')}</td>
        <td>${fmtTime(s.submittedAt)}</td>
      </tr>`).join('');
  }

  function renderAdjustHistory(list) {
    const box = $('#adjustHistory');
    if (list.length === 0) { box.innerHTML = ''; return; }
    box.innerHTML = '<h4>最近调整</h4>' + list.slice(0, 5).map((a) => `
      <div class="history-item">
        <span class="history-delta ${a.delta >= 0 ? 'plus' : 'minus'}">${a.delta >= 0 ? '+' : ''}${a.delta}</span>
        <span>${escapeHtml(a.dishName)}</span>
        <span style="color:var(--ink-3)">${escapeHtml(a.reason)}</span>
        <span class="history-time">${fmtTime(a.at)}</span>
      </div>`).join('');
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // 增加统计数据
  $('#adjustForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const dishId = $('#adjustDish').value;
    const count = parseInt($('#adjustCount').value, 10);
    if (!dishId || !Number.isFinite(count) || count === 0) { toast('请选择菜品并填写有效数量'); return; }
    const btn = $('#adjustBtn');
    btn.disabled = true;
    try {
      const res = await fetch('/api/admin/adjust', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dishId, count, reason: $('#adjustReason').value.trim() })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || '操作失败');
      toast(`已调整：${count > 0 ? '+' : ''}${count}，现在 ${data.after} 次`);
      $('#adjustReason').value = '';
      loadDashboard();
    } catch (err) {
      toast('操作失败：' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // 刷新
  $('#refreshBtn').addEventListener('click', () => { loadDashboard(); toast('数据已刷新'); });

  // 清空
  $('#resetBtn').addEventListener('click', async () => {
    if (!confirm('确定要清空所有提交记录和统计数据吗？此操作不可恢复。')) return;
    try {
      const res = await fetch('/api/admin/reset', { method: 'POST' });
      const data = await res.json();
      if (!data.ok) throw new Error('清空失败');
      toast('数据已清空');
      loadDashboard();
    } catch (err) { toast(err.message); }
  });

  loadRecipes();
  loadDashboard();
})();
