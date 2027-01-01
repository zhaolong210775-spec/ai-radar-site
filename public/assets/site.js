(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const base = new URL(document.documentElement.dataset.base, location.href);
  const storageKey = 'ai-radar:favorites:v1';
  const savedId = /^\d{4}-\d{2}-\d{2}-\d{6}-(daily|brief|query|topic)-\d{3,}(#[a-z0-9]+(?:-[a-z0-9]+)*)?$/;
  let records = {};
  let catalog = {};
  let noticeTimer;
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
    const entries = Object.entries(records).map(([id, when]) => ({ id, when, ...(catalog[id] ?? entryFromId(id)) }));
    entries.sort((a, b) => b.when.localeCompare(a.when) || a.id.localeCompare(b.id));
    list.replaceChildren();
    if (!entries.length) list.append(element('p', '还没有收藏。', 'empty'));
    for (const item of entries) {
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
    if (!button.isConnected) $('#favorites-list')?.focus({ preventScroll: true });
    announce(selected ? '已取消收藏' : '已收藏');
  });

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

  if ($('#favorites-list')) {
    fetch(new URL('edition.json', base), { cache: 'no-cache' })
      .then(response => response.json())
      .then(edition => {
        catalog = edition.entries;
        refreshFavorites();
      })
      .catch(() => {
        $('#favorites-status').textContent = '暂时无法加载收藏标题，仍可打开保存的原文。';
      });
  }
})();
