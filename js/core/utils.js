/* core/utils.js — Time, date and formatting helpers */

const p2 = n => String(n).padStart(2, '0'),
  mmss = s => p2(Math.floor(s / 60)) + ':' + p2(s % 60),
  hms = s => p2(Math.floor(s / 3600)) + ':' + mmss(s % 3600);
const fd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()),
  dayOff = () => {
    const [a, b] = ((S.set || {}).dayStart || '00:00').split(':');
    return (+a * 60 + +b) * 60000;
  },
  dkey = ts => fd(new Date(ts - dayOff())),
  today = () => dkey(Date.now()),
  addDays = n => {
    const d = new Date(Date.now() - dayOff());
    d.setDate(d.getDate() + n);
    return fd(d);
  };
