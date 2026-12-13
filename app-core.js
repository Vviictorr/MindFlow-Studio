/* MindFlow Studio — utilidades puras + arranque temprano (script clásico).
   Se carga en el <head> para capturar beforeinstallprompt antes de que
   Firebase termine y para registrar el service worker cuanto antes.
   Regla de cada ronda: subir la caché de sw.js y APP_VERSION a la vez. */
(function (global) {
  'use strict';

  var APP_VERSION = 'MindFlow Studio v4 · 13 dic 2026';
  var NAV_GLOBAL_KEY = 'mindflow_studio_nav_v1_global';
  var NAV_USER_PREFIX = 'mindflow_studio_nav_v1_';

  /* ---------- Navegación persistida (vista + mapa abierto) ---------- */
  function isValidNavState(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.view !== 'home' && obj.view !== 'editor') return false;
    if (obj.view === 'editor' && (typeof obj.mapId !== 'string' || !obj.mapId)) return false;
    if (obj.uid !== null && obj.uid !== undefined && typeof obj.uid !== 'string') return false;
    return true;
  }

  function serializeNavState(view, mapId, uid) {
    var isEditor = view === 'editor' && typeof mapId === 'string' && Boolean(mapId);
    var state = {
      view: isEditor ? 'editor' : 'home',
      mapId: isEditor ? mapId : null,
      uid: typeof uid === 'string' && uid ? uid : null,
      ts: Date.now()
    };
    return isValidNavState(state) ? state : null;
  }

  function parseNavState(raw) {
    if (!raw) return null;
    try {
      var obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return isValidNavState(obj) ? obj : null;
    } catch (_) {
      return null;
    }
  }

  /* ---------- Estado de instalación ---------- */
  // input: { standalone: bool, hasPrompt: bool, protocol: string }
  // output: 'installed' | 'ready' | 'file' | 'unavailable'
  function getInstallState(input) {
    var opts = input || {};
    if (opts.standalone) return 'installed';
    if (opts.protocol === 'file:') return 'file';
    if (opts.hasPrompt) return 'ready';
    return 'unavailable';
  }

  /* ---------- Copia de seguridad: saneado y planificación ---------- */
  var MAP_FIELDS = ['mapId', 'title', 'orientation', 'layout', 'hasManualDrag', 'themeId', 'fontScale', 'tree', 'relationships', 'updatedAt'];

  function isValidTree(node, depth, budget) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return false;
    if (depth > 30 || budget.count > 5000) return false;
    budget.count += 1;
    if (typeof node.id !== 'string' || !node.id) return false;
    if (node.children !== undefined) {
      if (!Array.isArray(node.children)) return false;
      for (var i = 0; i < node.children.length; i++) {
        if (!isValidTree(node.children[i], depth + 1, budget)) return false;
      }
    }
    return true;
  }

  // Relaciones (Ronda 4): campo opcional del mapa; se descartan las que
  // apuntan a nodos que ya no existen o a sí mismas. Mapas antiguos: [].
  function sanitizeRelationships(raw, tree) {
    if (!Array.isArray(raw) || !tree) return [];
    var ids = {};
    (function walk(n) { if (!n) return; ids[n.id] = true; (n.children || []).forEach(walk); })(tree);
    var seen = {}, out = [];
    raw.slice(0, 500).forEach(function (r, i) {
      if (!r || typeof r !== 'object') return;
      if (typeof r.fromId !== 'string' || typeof r.toId !== 'string') return;
      if (!ids[r.fromId] || !ids[r.toId] || r.fromId === r.toId) return;
      var key = r.fromId + '>' + r.toId;
      if (seen[key]) return; seen[key] = true;
      out.push({
        id: typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(r.id) ? r.id : 'rel_' + i + '_' + Math.random().toString(36).slice(2, 8),
        fromId: r.fromId, toId: r.toId,
        label: typeof r.label === 'string' ? r.label.slice(0, 80) : '',
        color: /^#[0-9A-Fa-f]{6}$/.test(r.color || '') ? r.color : '#F59E0B',
        style: ['solid', 'dashed', 'dotted'].indexOf(r.style) !== -1 ? r.style : 'dashed'
      });
    });
    return out;
  }

  function sanitizeMap(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (!isValidTree(raw.tree, 0, { count: 0 })) return null;
    var map = {};
    MAP_FIELDS.forEach(function (field) {
      if (raw[field] !== undefined) map[field] = raw[field];
    });
    if (typeof map.mapId !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(map.mapId)) {
      map.mapId = 'map_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    }
    map.title = typeof map.title === 'string' && map.title.trim() ? map.title.slice(0, 200) : 'Sin título';
    map.orientation = map.orientation === 'portrait' ? 'portrait' : 'landscape';
    map.layout = typeof map.layout === 'string' && map.layout ? map.layout : 'radial';
    map.hasManualDrag = Boolean(map.hasManualDrag);
    map.themeId = typeof map.themeId === 'string' && map.themeId ? map.themeId : 'xmind-classic';
    map.fontScale = typeof map.fontScale === 'number' && map.fontScale > 0 ? map.fontScale : 1;
    map.relationships = sanitizeRelationships(map.relationships, map.tree);
    map.updatedAt = typeof map.updatedAt === 'number' ? map.updatedAt : Date.now();
    return map;
  }

  // Acepta: { maps: [...] }, [...] o un solo mapa (exportación antigua).
  function sanitizeBackup(data) {
    var list = null;
    if (Array.isArray(data)) list = data;
    else if (data && Array.isArray(data.maps)) list = data.maps;
    else if (data && data.tree) list = [data];
    if (!list) return { maps: [], rejected: 0, valid: false };
    var byId = {};
    var rejected = 0;
    list.forEach(function (raw) {
      var map = sanitizeMap(raw);
      if (!map) { rejected += 1; return; }
      var prev = byId[map.mapId];
      if (!prev || (map.updatedAt || 0) >= (prev.updatedAt || 0)) byId[map.mapId] = map;
    });
    var maps = Object.keys(byId).map(function (id) { return byId[id]; });
    return { maps: maps, rejected: rejected, valid: maps.length > 0 };
  }

  // mode: 'merge' conserva lo que no está en la copia; 'overwrite' lo borra.
  function planImport(existingIds, backupIds, mode) {
    var backupSet = {};
    (backupIds || []).forEach(function (id) { backupSet[id] = true; });
    var toDelete = mode === 'overwrite'
      ? (existingIds || []).filter(function (id) { return !backupSet[id]; })
      : [];
    return { toWrite: (backupIds || []).slice(), toDelete: toDelete };
  }

  function mergeMapLists(existing, incoming) {
    var byId = {};
    (existing || []).concat(incoming || []).forEach(function (map) {
      if (!map || !map.mapId) return;
      var prev = byId[map.mapId];
      if (!prev || (map.updatedAt || 0) >= (prev.updatedAt || 0)) byId[map.mapId] = map;
    });
    return Object.keys(byId)
      .map(function (id) { return byId[id]; })
      .sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
  }


  /* ---------- Esquema / Markdown / OPML / búsqueda (Ronda 2) ---------- */
  function escapeXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function unescapeXml(str) {
    return String(str == null ? '' : str)
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
      .replace(/&amp;/g, '&');
  }
  function normalizeLink(raw) {
    var v = String(raw || '').trim();
    if (!v) return '';
    if (/^(javascript|data|vbscript):/i.test(v)) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v;
    return v.slice(0, 2000);
  }
  function nodeLabel(node) {
    var t = String((node && node.text) || 'Tema').trim() || 'Tema';
    return (node && (node.icon || node.emoji) ? (node.icon || node.emoji) + ' ' : '') + t;
  }
  function flattenOutline(tree) {
    var out = [];
    (function walk(node, depth, path) {
      if (!node) return;
      var label = nodeLabel(node);
      out.push({ id: node.id, text: String(node.text || 'Tema'), label: label, depth: depth,
        path: path.concat(label), note: node.note || '', link: node.link || '',
        priority: node.priority || '', done: Boolean(node.done) });
      (node.children || []).forEach(function (c) { walk(c, depth + 1, path.concat(label)); });
    })(tree, 0, []);
    return out;
  }
  function treeToMarkdown(tree, title, relationships) {
    var lines = ['# ' + String(title || nodeLabel(tree) || 'Mapa mental'), ''];
    (function walk(node, depth) {
      if (!node) return;
      if (depth > 0) {
        var mark = node.done ? '[x] ' : '';
        var prio = node.priority ? ' (' + node.priority + ')' : '';
        var link = node.link ? ' — ' + normalizeLink(node.link) : '';
        lines.push(new Array(depth).join('  ') + '- ' + mark + nodeLabel(node) + prio + link);
        if (node.note) lines.push(new Array(depth + 1).join('  ') + '> ' + String(node.note).replace(/\n+/g, ' '));
        if (node.image && !/^data:/i.test(node.image)) lines.push(new Array(depth + 1).join('  ') + '![' + nodeLabel(node) + '](' + node.image + ')');
      }
      (node.children || []).forEach(function (c) { walk(c, depth + 1); });
    })(tree, 0);
    var rels = sanitizeRelationships(relationships, tree);
    if (rels.length) {
      var byId = {};
      flattenOutline(tree).forEach(function (it) { byId[it.id] = it.label; });
      lines.push('', '## Relaciones', '');
      rels.forEach(function (r) {
        lines.push('- ' + (byId[r.fromId] || r.fromId) + ' → ' + (byId[r.toId] || r.toId) + (r.label ? ' (' + r.label + ')' : ''));
      });
    }
    return lines.join('\n') + '\n';
  }
  function treeToOpml(tree, title, relationships) {
    function outline(node, indent) {
      var attrs = ' text="' + escapeXml(nodeLabel(node)) + '"';
      if (node.note) attrs += ' _note="' + escapeXml(node.note) + '"';
      if (node.link) attrs += ' url="' + escapeXml(normalizeLink(node.link)) + '"';
      if (node.image && !/^data:/i.test(node.image)) attrs += ' image="' + escapeXml(node.image) + '"';
      var kids = node.children || [];
      if (!kids.length) return indent + '<outline' + attrs + '/>';
      return indent + '<outline' + attrs + '>\n' +
        kids.map(function (c) { return outline(c, indent + '  '); }).join('\n') +
        '\n' + indent + '</outline>';
    }
    var rels = sanitizeRelationships(relationships, tree);
    var relXml = '';
    if (rels.length) {
      var byId = {};
      flattenOutline(tree).forEach(function (it) { byId[it.id] = it.label; });
      relXml = '\n    <outline text="Relaciones">' + rels.map(function (r) {
        return '\n      <outline text="' + escapeXml((byId[r.fromId] || r.fromId) + ' → ' + (byId[r.toId] || r.toId) + (r.label ? ' (' + r.label + ')' : '')) + '"/>';
      }).join('') + '\n    </outline>';
    }
    return '<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>' +
      escapeXml(title || nodeLabel(tree)) + '</title></head>\n  <body>\n' +
      outline(tree, '    ') + relXml + '\n  </body>\n</opml>\n';
  }
  var idCounter = 0;
  function freshId(prefix) {
    idCounter += 1;
    return (prefix || 'n_') + Date.now().toString(36) + '_' + idCounter + '_' + Math.random().toString(36).slice(2, 7);
  }
  function parseMarkdownOutline(text, fallbackTitle) {
    var lines = String(text || '').split(/\r?\n/);
    var root = null;
    var stack = [];
    lines.forEach(function (raw) {
      var heading = raw.match(/^(#{1,6})\s+(.+)$/);
      var bullet = raw.match(/^(\s*)[-*+]\s+(?:\[( |x|X)\]\s+)?(.+)$/);
      var note = raw.match(/^\s*>\s?(.*)$/);
      if (note && stack.length) {
        var top = stack[stack.length - 1].node;
        top.note = ((top.note ? top.note + '\n' : '') + note[1]).slice(0, 4000);
        return;
      }
      var depth, label, done = false;
      if (heading) { depth = heading[1].length - 1; label = heading[2].trim(); }
      else if (bullet) { depth = Math.floor(bullet[1].replace(/\t/g, '  ').length / 2) + 1; label = bullet[3].trim(); done = /x/i.test(bullet[2] || ''); }
      else if (raw.trim() && !root) { depth = 0; label = raw.trim(); }
      else return;
      label = label.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
      var node = { id: freshId(), text: label.slice(0, 300) || 'Tema', emoji: '', shape: depth === 0 ? 'pill' : 'rounded', children: [] };
      if (done) node.done = true;
      if (!root) { root = node; stack = [{ depth: 0, node: node }]; return; }
      while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
      if (!stack.length) stack = [{ depth: 0, node: root }];
      stack[stack.length - 1].node.children.push(node);
      stack.push({ depth: depth, node: node });
    });
    if (!root) root = { id: freshId(), text: fallbackTitle || 'Mapa importado', emoji: '', shape: 'pill', children: [] };
    return root;
  }
  function parseOpml(text) {
    var src = String(text || '');
    var titleMatch = src.match(/<title>([\s\S]*?)<\/title>/i);
    var tokens = src.match(/<outline\b[^>]*\/?>|<\/outline\s*>/gi) || [];
    var root = null, stack = [];
    tokens.forEach(function (tok) {
      if (/^<\/outline/i.test(tok)) { stack.pop(); return; }
      function attr(name) {
        var m = tok.match(new RegExp(name + '\\s*=\\s*"([^"]*)"', 'i')) || tok.match(new RegExp(name + "\\s*=\\s*'([^']*)'", 'i'));
        return m ? unescapeXml(m[1]) : '';
      }
      var node = { id: freshId(), text: (attr('text') || attr('title') || 'Tema').slice(0, 300),
        emoji: '', shape: stack.length === 0 ? 'pill' : 'rounded', children: [] };
      var note = attr('_note') || attr('note'); if (note) node.note = note.slice(0, 4000);
      var link = normalizeLink(attr('url') || attr('htmlUrl')); if (link) node.link = link;
      if (!root) root = node;
      else if (stack.length) stack[stack.length - 1].children.push(node);
      else root.children.push(node);
      if (!/\/>$/.test(tok)) stack.push(node);
    });
    if (!root) return null;
    return { title: titleMatch ? unescapeXml(titleMatch[1]).trim() : root.text, tree: root };
  }
  function cloneSubtreeWithNewIds(node) {
    if (!node) return null;
    var copy = JSON.parse(JSON.stringify(node));
    (function reid(n) {
      n.id = freshId();
      delete n.x; delete n.y; delete n.w; delete n.h;
      delete n.lockedW; delete n.lockedH; delete n.lockedFontSize; delete n.computedFontSize;
      (n.children || []).forEach(reid);
    })(copy);
    return copy;
  }
  function searchTree(tree, query) {
    var q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    return flattenOutline(tree).filter(function (item) {
      return (item.label + ' ' + item.note + ' ' + item.link).toLowerCase().indexOf(q) !== -1;
    });
  }
  function countNodes(tree) {
    var n = 0;
    (function walk(node) { if (!node) return; n += 1; (node.children || []).forEach(walk); })(tree);
    return n;
  }

  var api = {
    APP_VERSION: APP_VERSION,
    NAV_GLOBAL_KEY: NAV_GLOBAL_KEY,
    NAV_USER_PREFIX: NAV_USER_PREFIX,
    isValidNavState: isValidNavState,
    serializeNavState: serializeNavState,
    parseNavState: parseNavState,
    getInstallState: getInstallState,
    sanitizeMap: sanitizeMap,
    sanitizeRelationships: sanitizeRelationships,
    sanitizeBackup: sanitizeBackup,
    planImport: planImport,
    mergeMapLists: mergeMapLists,
    escapeXml: escapeXml,
    normalizeLink: normalizeLink,
    flattenOutline: flattenOutline,
    treeToMarkdown: treeToMarkdown,
    treeToOpml: treeToOpml,
    parseMarkdownOutline: parseMarkdownOutline,
    parseOpml: parseOpml,
    cloneSubtreeWithNewIds: cloneSubtreeWithNewIds,
    searchTree: searchTree,
    countNodes: countNodes
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }

  global.MindFlowCore = api;

  /* ---------- Arranque temprano en el navegador ---------- */
  global.__mfDeferredPrompt = null;
  global.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    global.__mfDeferredPrompt = e;
    global.dispatchEvent(new Event('mf-install-available'));
  });
  global.addEventListener('appinstalled', function () {
    global.__mfDeferredPrompt = null;
    global.dispatchEvent(new Event('mf-installed'));
  });

  if ('serviceWorker' in navigator && /^https?:$/.test(global.location.protocol)) {
    var hadController = Boolean(navigator.serviceWorker.controller);
    var reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController || reloading) return;
      reloading = true;
      global.location.reload();
    });
    global.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        reg.update().catch(function () {});
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') reg.update().catch(function () {});
        });
      }).catch(function () {});
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
