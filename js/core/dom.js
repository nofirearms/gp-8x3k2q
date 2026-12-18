/* core/dom.js — DOM helpers: $ (querySelector), uid, h (element factory) */

const $ = s => document.querySelector(s),
  uid = () => Math.random().toString(36).slice(2, 9);
const h = (t, p = {}, ...k) => {
  const e = document.createElement(t);
  for (const a in p) {
    const v = p[a];
    if (a.startsWith('on') || ['value', 'selected', 'checked'].includes(a)) e[a] = v;
    else if (a == 'cls') e.className = v;
    else e.setAttribute(a, v);
  }
  e.append(...k.flat().filter(x => x != null && x !== false));
  return e;
};
