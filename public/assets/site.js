(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const base = new URL(document.documentElement.dataset.base, location.href);
  const storageKey = 'ai-radar:favorites:v1';
  const savedId = /^\d{4}-\d{2}-\d{2}-\d{6}-(daily|brief|query|topic)-\d{3,}(#[a-z0-9]+(?:-[a-z0-9]+)*)?$/;
  let records = {};
  let catalog = {};
  let noticeTimer;
  let dismissedVersion;
  let lastCheck = 0;
  const beijingDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });

  function announce(message) {
    const notice = $('#notice');
    notice.textContent = message;
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 6100);
  }

  function readSaved() {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.entries(value).some(([id, timestamp]) => (
      !savedId.test(id) || typeof timestamp !== 'string' || !Number.isFinite(Date.parse(timestamp))
    ))) throw new Error('Invalid favorites');
    return value;
  }

  function entryFromId(id) {
    const [doc, fragment] = id.split('#');
    return {
      title: '查看原文',
      date: doc.slice(0, 10),
      type: fragment ? '条目' : ({ daily: '早报', brief: '简报', query: '即时查询', topic: '专题' })[doc.split('-')[4]],
      url: 'archive/' + doc.slice(0, 10).replaceAll('-', '/') + '/' + doc.slice(11) + '/' + (fragment ? '#' + fragment : ''),
    };
  }

  function normalized(value) {
    return value.normalize('NFKC').toLocaleLowerCase('zh-CN').trim();
  }

  function matches(value, query) {
    const words = value => normalized(value).replace(/[._/-]+/g, ' ').trim();
    const text = words(value);
    return words(query).split(/\s+/).every(word => text.includes(word));
  }

  function updateButtons() {
    document.querySelectorAll('[data-save]').forEach(button => {
      const selected = Object.hasOwn(records, button.dataset.save);
      button.textContent = selected ? '★ 已收藏' : '☆ 收藏';
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = false;
    });
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function renderFavorites() {
    const list = $('#favorites-list');
    if (!list) return;
    const type = $('#favorites-type');
    const selected = type.value;
    const entries = Object.entries(records).map(([id, when]) => ({ id, when, ...(catalog[id] ?? entryFromId(id)) }));
    const types = [...new Set(entries.map(item => item.type))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    type.replaceChildren(new Option('全部类型', ''), ...types.map(name => new Option(name, name)));
    type.value = types.includes(selected) ? selected : '';
    const query = $('#favorites-search').value;
    const visible = entries.filter(item => (!type.value || item.type === type.value) && matches(item.title, query));
    visible.sort((a, b) => b.when.localeCompare(a.when) || a.id.localeCompare(b.id));
    list.replaceChildren();
    $('#favorites-status').textContent = entries.length ? '显示 ' + visible.length + ' 条，共 ' + entries.length + ' 条收藏' : '';
    if (!visible.length) {
      const empty = element('div', entries.length ? '没有匹配的收藏。' : '还没有收藏。到首页或正文点击「☆ 收藏」。', 'empty');
      if (!entries.length) {
        const home = element('a', '返回首页 →');
        home.href = base;
        empty.append(element('p', ''));
        empty.lastChild.append(home);
      }
      list.append(empty);
    }
    for (const item of visible) {
      const card = element('article', '', 'entry');
      const text = element('div', '', 'entry-text');
      const title = element('h3', '');
      const link = element('a', item.title);
      link.href = new URL(item.url, base);
      title.append(link);
      const savedTime = new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      }).format(new Date(item.when));
      const when = element('time', savedTime);
      when.dateTime = item.when;
      const meta = element('p', '收藏于 ', 'saved-time');
      meta.append(when);
      text.append(element('div', item.type + ' · 发布于 ' + item.date, 'eyebrow'), title, meta);
      const remove = element('button', '★ 已收藏', 'star');
      remove.dataset.save = item.id;
      remove.type = 'button';
      card.append(text, remove);
      list.append(card);
    }
  }

  function refreshFavorites() {
    try {
      records = readSaved();
      renderFavorites();
    } catch {
      const status = $('#favorites-status');
      if (status) status.textContent = '无法读取收藏。请检查浏览器是否允许网站存储。';
    }
    updateButtons();
  }

  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-save]');
    if (!button) return;
    const id = button.dataset.save;
    if (!savedId.test(id)) return;
    let selected;
    const persist = () => {
      const snapshot = readSaved();
      selected = Object.hasOwn(snapshot, id);
      if (selected) delete snapshot[id];
      else snapshot[id] = new Date().toISOString();
      localStorage.setItem(storageKey, JSON.stringify(snapshot));
      records = snapshot;
    };
    try {
      if (navigator.locks) await navigator.locks.request(storageKey, persist);
      else persist();
    } catch {
      announce('收藏保存失败。请检查浏览器是否允许网站存储。');
      return;
    }
    renderFavorites();
    updateButtons();
    if (!button.isConnected) $('#favorites-search')?.focus({ preventScroll: true });
    announce(selected ? '已取消收藏' : '已收藏');
  });

  const favoriteSearch = $('#favorites-search');
  favoriteSearch?.addEventListener('input', () => { renderFavorites(); updateButtons(); });
  $('#favorites-type')?.addEventListener('change', () => { renderFavorites(); updateButtons(); });
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) refreshFavorites();
  });
  window.addEventListener('pageshow', refreshFavorites);
  refreshFavorites();

  const theme = $('#theme');
  const system = matchMedia('(prefers-color-scheme: dark)');
  const currentTheme = () => document.documentElement.dataset.theme || (system.matches ? 'dark' : 'light');
  const updateThemeButton = () => {
    const dark = currentTheme() === 'dark';
    theme.setAttribute('aria-pressed', String(dark));
    theme.setAttribute('aria-label', dark ? '切换浅色模式' : '切换深色模式');
  };
  updateThemeButton();
  system.addEventListener('change', updateThemeButton);
  theme.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('ai-radar:theme', next); } catch { /* Applies to this page. */ }
    updateThemeButton();
  });

  const search = $('#search');
  if (search) {
    const tag = $('#tag');
    const params = new URL(location.href).searchParams;
    search.value = params.get('q') || '';
    tag.value = params.get('tag') || '';
    if (!tag.value) tag.selectedIndex = 0;
    const rows = [...document.querySelectorAll('[data-search-row]')].map(row => ({
      row, tags: JSON.parse(row.dataset.tags), text: row.textContent + ' ' + JSON.parse(row.dataset.tags).join(' '),
    }));
    const filter = () => {
      const query = search.value.trim();
      let count = 0;
      for (const entry of rows) {
        const visible = (!tag.value || entry.tags.includes(tag.value)) && matches(entry.text, query);
        entry.row.hidden = !visible;
        if (visible) count++;
        const details = entry.row.querySelector('details');
        details.open = Boolean(query || tag.value);
      }
      $('#search-empty').hidden = Boolean(count);
      $('#results-count').textContent = '找到 ' + count + ' 份记录';
      const url = new URL(location.href);
      for (const [key, value] of [['q', query], ['tag', tag.value]]) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      if (url.href !== location.href) history.replaceState(null, '', url);
    };
    search.addEventListener('input', filter);
    tag.addEventListener('change', filter);
    filter();
    search.disabled = false;
    tag.disabled = false;
  }

  const homeDaily = $('[data-home-daily]');
  const dailyPanels = [...document.querySelectorAll('[data-daily-date]')];
  const dailyHistory = [...document.querySelectorAll('[data-daily-history]')];
  let dayTimer;

  function updateHomeDate() {
    if (!homeDaily) return;
    const now = new Date();
    const today = beijingDate.format(now);
    if (homeDaily.dataset.beijingDate !== today) {
      homeDaily.dataset.beijingDate = today;
      const selected = dailyPanels.find(panel => panel.dataset.dailyDate <= today);
      const current = selected?.dataset.dailyDate === today;
      for (const panel of dailyPanels) panel.hidden = panel !== selected;
      for (const entry of dailyHistory) {
        entry.hidden = !selected || entry.dataset.dailyHistory >= selected.dataset.dailyDate;
      }
      $('[data-daily-status]').textContent = current ? '今日早报' : '今日早报待发布';
      $('[data-daily-fallback]').hidden = current || !selected;
      $('[data-daily-empty]').hidden = Boolean(selected);
      $('[data-daily-history-empty]').hidden = dailyHistory.some(entry => !entry.hidden);
    }
    const fresh = $('[data-fresh-date]');
    if (fresh) {
      const current = today === fresh.dataset.freshDate;
      fresh.querySelector('.entries').hidden = !current;
      fresh.querySelector('[data-fresh-empty]').hidden = current;
      fresh.querySelector('.section-head a').textContent = current ? '当日归档 ↗' : '最近归档 ↗';
    }
    clearTimeout(dayTimer);
    const midnight = Date.parse(today + 'T00:00:00+08:00') + 86400000;
    dayTimer = setTimeout(updateHomeDate, Math.max(1, midnight - Date.now()));
  }

  async function checkEdition() {
    if (Date.now() - lastCheck < 15000) return;
    lastCheck = Date.now();
    try {
      const manifest = new URL('edition.json', base);
      manifest.searchParams.set('check', String(Math.floor(Date.now() / 60000)));
      const response = await fetch(manifest, { cache: 'no-store' });
      if (!response.ok) throw new Error('Edition unavailable');
      const edition = await response.json();
      if (favoriteSearch) {
        catalog = edition.entries;
        renderFavorites();
        updateButtons();
      }
      if (edition.version !== document.documentElement.dataset.version && edition.version !== dismissedVersion) {
        const link = $('[data-new-edition]');
        const destination = new URL(homeDaily ? './' : edition.latest, base);
        destination.searchParams.set('v', edition.version);
        link.href = destination;
        $('#update').hidden = false;
        $('#dismiss-update').onclick = () => { dismissedVersion = edition.version; $('#update').hidden = true; };
      }
    } catch {
      if (favoriteSearch && !Object.keys(catalog).length && Object.keys(records).length) {
        $('#favorites-status').textContent = '暂时无法加载收藏标题，仍可打开保存的原文。';
      }
    }
  }
  updateHomeDate();
  checkEdition();
  setInterval(checkEdition, 90000);
  const refreshPage = () => { updateHomeDate(); checkEdition(); };
  window.addEventListener('pageshow', refreshPage);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshPage(); });
})();
