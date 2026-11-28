/* Mini moteur de rendu de la maquette Amido (remplace le moteur de Claude). */
(function () {
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    Object.assign(this.state, typeof patch === 'function' ? patch(this.state) : patch);
    if (this.__render) this.__render();
  };
  window.DCLogic = DCLogic;

  var HOLE = /\{\{([^}]*)\}\}/g;
  function get(scope, expr) {
    expr = expr.trim();
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    var parts = expr.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) { if (v == null) return undefined; v = v[parts[i]]; }
    return v;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, e) { var v = get(scope, e); return v == null || v === false ? '' : String(v); });
  }
  function single(str) { var m = /^\s*\{\{([^}]*)\}\}\s*$/.exec(str); return m ? m[1] : null; }

  function bind(el, type) {
    el.__bound = el.__bound || {};
    if (el.__bound[type]) return;
    el.__bound[type] = true;
    el.addEventListener(type, function (e) { var f = el.__on && el.__on[type]; if (typeof f === 'function') f(e); });
  }

  function build(node, scope, out) {
    if (node.nodeType === 3) { out.push(document.createTextNode(interp(node.nodeValue, scope))); return; }
    if (node.nodeType === 8) { return; }
    if (node.nodeType !== 1) return;
    var tag = node.nodeName.toLowerCase();
    var kids = node.content ? node.content.childNodes : node.childNodes;
    if (tag === 'sc-for') {
      var list = get(scope, single(node.getAttribute('list')) || '') || [];
      var as = node.getAttribute('as') || 'item';
      for (var i = 0; i < list.length; i++) {
        var sub = Object.create(scope); sub[as] = list[i];
        for (var j = 0; j < kids.length; j++) build(kids[j], sub, out);
      }
      return;
    }
    if (tag === 'sc-if') {
      if (get(scope, single(node.getAttribute('value')) || 'false')) for (var k = 0; k < kids.length; k++) build(kids[k], scope, out);
      return;
    }
    var el = node.cloneNode(false);
    var attrs = Array.prototype.slice.call(node.attributes);
    for (var a = 0; a < attrs.length; a++) {
      var name = attrs[a].name, val = attrs[a].value;
      if (name.indexOf('hint-') === 0) { el.removeAttribute(name); continue; }
      if (val.indexOf('{{') < 0) continue;
      if (/^on/i.test(name)) {
        el.removeAttribute(name);
        var type = name.slice(2).toLowerCase();
        el.__on = el.__on || {};
        el.__on[type] = get(scope, single(val) || '');
        continue;
      }
      el.setAttribute(name, interp(val, scope));
    }
    var childOut = [];
    for (var c = 0; c < kids.length; c++) build(kids[c], scope, childOut);
    for (var d = 0; d < childOut.length; d++) el.appendChild(childOut[d]);
    return out.push(el);
  }

  function syncEl(old, nw) {
    var oa = Array.prototype.slice.call(old.attributes);
    for (var i = 0; i < oa.length; i++) if (!nw.hasAttribute(oa[i].name)) old.removeAttribute(oa[i].name);
    var na = nw.attributes;
    for (var j = 0; j < na.length; j++) if (old.getAttribute(na[j].name) !== na[j].value) old.setAttribute(na[j].name, na[j].value);
    old.__on = nw.__on || null;
    if (old.__on) for (var t in old.__on) bind(old, t);
    morph(old, Array.prototype.slice.call(nw.childNodes));
  }
  function prep(n) {
    if (n.nodeType !== 1) return n;
    if (n.__on) for (var t in n.__on) bind(n, t);
    for (var c = n.firstChild; c; c = c.nextSibling) prep(c);
    return n;
  }
  function morph(parent, list) {
    for (var i = 0; i < list.length; i++) {
      var old = parent.childNodes[i], nw = list[i];
      if (!old) { parent.appendChild(prep(nw)); continue; }
      if (old.nodeType !== nw.nodeType || old.nodeName !== nw.nodeName) { parent.replaceChild(prep(nw), old); continue; }
      if (old.nodeType === 3) { if (old.nodeValue !== nw.nodeValue) old.nodeValue = nw.nodeValue; continue; }
      syncEl(old, nw);
    }
    while (parent.childNodes.length > list.length) parent.removeChild(parent.lastChild);
  }

  var current = null;
  function mount(mode) {
    var app = document.getElementById('app');
    var tpl = document.getElementById(mode === 'm' ? 'tpl-m' : 'tpl-d').content;
    document.getElementById('amido-style').textContent = window.AMIDO_CSS[mode];
    var Comp = mode === 'm' ? window.AmidoMobile : window.AmidoDesktop;
    var prevState = current && current.comp.state;
    app.innerHTML = '';
    var comp = new Comp({});
    if (prevState) ['pack', 'inCart', 'img'].forEach(function (k) { if (k in prevState) comp.state[k] = prevState[k]; });
    comp.__render = function () {
      var out = [], scope = comp.renderVals();
      for (var i = 0; i < tpl.childNodes.length; i++) build(tpl.childNodes[i], scope, out);
      morph(app, out);
    };
    current = { mode: mode, comp: comp };
    comp.__render();
  }
  window.DCLite = {
    start: function () {
      var mq = window.matchMedia('(max-width: 700px)');
      var pick = function () { var m = mq.matches ? 'm' : 'd'; if (!current || current.mode !== m) mount(m); };
      pick();
      if (mq.addEventListener) mq.addEventListener('change', pick); else mq.addListener(pick);
    }
  };
})();
