/* Mockup device clock, shared by Device Behavior and System Info. Demo only: kept in this browser.
   offset = device time minus browser time in ms, or null for a clock that was never set.
   Named zones switch daylight saving time by themselves (Intl rules); "fixed:<minutes>" never does.
   ?clock=unset shows the never-set state, ?clock=reset goes back to the demo default. */
var WWClock = (function () {
  var KEY = 'wwClock';
  var US = [
    ['America/New_York', 'Eastern'],
    ['America/Chicago', 'Central'],
    ['America/Denver', 'Mountain'],
    ['America/Phoenix', 'Arizona'],
    ['America/Los_Angeles', 'Pacific'],
    ['America/Anchorage', 'Alaska'],
    ['Pacific/Honolulu', 'Hawaii']
  ];
  var NO_DST = { 'America/Phoenix': true, 'Pacific/Honolulu': true };
  var ALIASES = {
    'America/Detroit': 'America/New_York', 'America/Indiana/Indianapolis': 'America/New_York',
    'America/Indianapolis': 'America/New_York', 'America/Kentucky/Louisville': 'America/New_York',
    'America/Louisville': 'America/New_York', 'America/Boise': 'America/Denver',
    'America/Juneau': 'America/Anchorage'
  };
  var FIXED = [-720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120, -60, 0,
    60, 120, 180, 210, 240, 270, 300, 330, 345, 360, 390, 420, 480, 540, 570, 600, 660, 720, 780, 840];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function phoneZone() {
    var id = null;
    try { id = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {}
    if (!id || /^(Etc\/|UTC$|GMT)/.test(id)) return 'fixed:' + (-new Date().getTimezoneOffset());
    return ALIASES[id] || id;
  }

  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    // Default: a clock that runs about 3 minutes behind, so "Set from Phone" has a visible effect.
    return s && s.zone ? s : { offset: -187000, zone: phoneZone() };
  }
  var state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  var param = /[?&]clock=(unset|reset)/.exec(location.search);
  if (param) {
    state = { offset: param[1] === 'unset' ? null : -187000, zone: phoneZone() };
    save();
  }

  /* Wall-clock fields of a moment in a zone, as if they were UTC. */
  function wall(ms, zone) {
    var fixed = /^fixed:(-?\d+)$/.exec(zone);
    if (fixed) return ms + Number(fixed[1]) * 60000;
    var p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric',
      day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = Number(x.value); });
    return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  }
  function offsetMinutes(ms, zone) { return Math.round((wall(ms, zone) - ms) / 60000); }

  function utcText(min) {
    var a = Math.abs(min);
    return 'UTC' + (min < 0 ? '−' : '+') + pad(Math.floor(a / 60)) + ':' + pad(a % 60);
  }

  /* [{value, label}] for the Time Zone selector: US zones, the phone's own zone if it is not one of them,
     then fixed offsets. Named zones show the offset in force today. */
  function zones() {
    var now = Date.now();
    var list = US.map(function (z) {
      return { value: z[0], label: z[1] + ' (' + utcText(offsetMinutes(now, z[0])) + (NO_DST[z[0]] ? ', no DST' : '') + ')' };
    });
    [phoneZone(), state.zone].forEach(function (id) {
      if (id.indexOf('fixed:') === 0 || list.some(function (o) { return o.value === id; })) return;
      list.push({ value: id, label: id.split('/').pop().replace(/_/g, ' ').replace('Kiev', 'Kyiv') + ' (' + utcText(offsetMinutes(now, id)) + ')' });
    });
    var fixed = FIXED.slice();
    var own = /^fixed:(-?\d+)$/.exec(phoneZone());
    if (own && fixed.indexOf(Number(own[1])) < 0) fixed.push(Number(own[1]));
    fixed.sort(function (a, b) { return a - b; }).forEach(function (m) {
      list.push({ value: 'fixed:' + m, label: utcText(m) + ' (fixed, no DST)' });
    });
    return list;
  }

  /* Short label: EST/EDT and the like for US zones, otherwise UTC+3. */
  function shortZone(ms, zone) {
    if (zone.indexOf('fixed:') !== 0) {
      var part = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' })
        .formatToParts(new Date(ms)).filter(function (x) { return x.type === 'timeZoneName'; })[0];
      if (part && !/^GMT/.test(part.value)) return part.value;
    }
    var min = offsetMinutes(ms, zone), a = Math.abs(min);
    return 'UTC' + (min < 0 ? '−' : '+') + Math.floor(a / 60) + (a % 60 ? ':' + pad(a % 60) : '');
  }

  function now() { return state.offset === null ? null : Date.now() + state.offset; }

  /* Device time in its zone: {date:'YYYY-MM-DD', time:'HH:MM', text, short} or null. */
  function read() {
    var ms = now();
    if (ms === null) return null;
    var d = new Date(wall(ms, state.zone));
    var date = d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
    var hm = pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
    return {
      date: d.toISOString().slice(0, 10),
      time: hm,
      text: date + ', ' + hm + ':' + pad(d.getUTCSeconds()),
      short: date + ', ' + hm + ' ' + shortZone(ms, state.zone)
    };
  }

  return {
    read: read,
    zones: zones,
    zone: function () { return state.zone; },
    setZone: function (zone) { state.zone = zone; save(); },
    /* date 'YYYY-MM-DD' and time 'HH:MM', taken as wall time in the selected zone. */
    set: function (date, time) {
      var local = Date.parse(date + 'T' + time + ':00Z');
      if (isNaN(local)) return false;
      var first = local - offsetMinutes(local, state.zone) * 60000;
      var ms = local - offsetMinutes(first, state.zone) * 60000;
      state.offset = ms - Date.now();
      save();
      return true;
    },
    setFromPhone: function () { state.zone = phoneZone(); state.offset = 0; save(); }
  };
})();
