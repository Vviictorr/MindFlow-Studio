/* MindFlow Studio — utilidades puras + arranque temprano (script clásico).
   Se carga en el <head> para capturar beforeinstallprompt antes de que
   Firebase termine y para registrar el service worker cuanto antes.
   Regla de cada ronda: subir la caché de sw.js y APP_VERSION a la vez. */
(function (global) {
  'use strict';

  var APP_VERSION = 'MindFlow Studio v1 · 11 dic 2026';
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
  var MAP_FIELDS = ['mapId', 'title', 'orientation', 'layout', 'hasManualDrag', 'themeId', 'fontScale', 'tree', 'updatedAt'];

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

  var api = {
    APP_VERSION: APP_VERSION,
    NAV_GLOBAL_KEY: NAV_GLOBAL_KEY,
    NAV_USER_PREFIX: NAV_USER_PREFIX,
    isValidNavState: isValidNavState,
    serializeNavState: serializeNavState,
    parseNavState: parseNavState,
    getInstallState: getInstallState,
    sanitizeMap: sanitizeMap,
    sanitizeBackup: sanitizeBackup,
    planImport: planImport,
    mergeMapLists: mergeMapLists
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
