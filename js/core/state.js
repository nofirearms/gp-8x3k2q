/* core/state.js — Global application state (S, V, RS, R) and current-card accessors */

let S = {folders: [], cards: []},
  V = {
    tabs: [],
    cur: null,
    edit: false,
    ci: 0,
    draw: false,
    col: '#ff3b30',
    tool: 'pen',
    draft: null,
    isNew: false,
    drawer: false,
    zoom: 1,
    sel: null,
    snap: {},
    mode: {},
    newIds: new Set()
  },
  RS = {},
  selF = null,
  onlyToday = true;
const rs = id => RS[id] || (RS[id] = {pi: -1, run: false}),
  R = {
    get pi() {
      return rs(V.cur).pi;
    },
    set pi(v) {
      rs(V.cur).pi = v;
    },
    get run() {
      return rs(V.cur).run;
    },
    set run(v) {
      rs(V.cur).run = v;
    }
  };
const cur = () => S.cards.find(c => c.id == V.cur),
  dur = p => Math.round(p.min * 60);
