/* Ecoforest ecoGEO – card per Home Assistant
   type: custom:ecoforest-pdc-card
   prefix: sensor.c_t_ecoforest_ecogeo_1_9_   (facoltativo)
   title: Pompa di calore                     (facoltativo)
   subtitle: Ecoforest ecoGEO 1-9 HTR         (facoltativo)
   hours: 24                                  (facoltativo, periodo iniziale dei grafici: 6, 24, 72, 168)
   htr_entity: binary_sensor.xxx              (facoltativo: HTR attivo, anche in raffrescamento)
   max_rpm: 9000                              (facoltativo: giri massimi del compressore per l'anello)
   image: /local/ecogeo.png                   (facoltativo: foto scontornata della pompa, fa da sfondo al riquadro)
   demo: true                                 (facoltativo: tasti per simulare le modalità)
   theme: auto | dark | light                 (facoltativo: di default segue il tema di Home Assistant) */
(() => {
const VERSION = '0.18.4';
const K = {
  mode: 'modalita_di_lavoro', season: 'modo_stagionale', alarm: 'stato_allarme',
  pin: 'potenza_elettrica_assorbita', pout: 'potenza_utile_resa', cop: 'cop', eer: 'eer',
  rpm: 'giri_compressore_rpm', tout: 'temperatura_esterna',
  gsup: 'temperatura_mandata_sonde', gret: 'temperatura_ritorno_sonde',
  gpress: 'pressione_circuito_sonde', gpump: 'pompa_captazione',
  bufh: 'temperatura_accumulo_tecnico_sonda_riscaldamento', bufc: 'temperatura_accumulo_tecnico_sonda_raffrescamento',
  bufsph: 'setpoint_accumulo_riscaldamento', bufspc: 'setpoint_accumulo_tecnico_raffrescamento',
  prod: 'temperatura_di_produzione_dg1_in_riscaldamento', pret: 'temperatura_ritorno_produzione',
  ppump: 'pompa_produzione', ppress: 'pressione_circuito_produzione',
  sg2: 'temperatura_di_mandata_sg2', sg2sph: 'setpoint_riscaldamento_sg2', sg2spc: 'setpoint_raffrescamento_sg2',
  valve: 'regolazione_sg2', dhw: 'temperatura_acs', dhwsp: 'setpoint_acs_in_vigore_fascia_oraria',
  spfm: 'spf_mensile', spfy: 'spf_annuale', heatm: 'energia_di_riscaldamento_mensile',
  coolm: 'energia_di_raffreddamento_mensile', elm: 'consumo_elettrico_mensile',
  heaty: 'energia_di_riscaldamento_annuale', cooly: 'energia_di_raffreddamento_annuale', ely: 'consumo_elettrico_annuale'
};
const C = { red: '#d6837c', blue: '#7fa3d9', heat: '#e0a273', dhw: '#d6837c', cool: '#86c4cf', green: '#8fc79a', yellow: '#e3cf86', ground: '#b89a7a', grey: '#8e8e93', purple: '#b49ad6' };
const SERIES = {
  pw: [['pin', 'Assorbita', C.yellow, 'W'], ['pout', 'Resa', C.red, 'W']],
  pwlg: [['pin', 'Assorbita', C.yellow], ['pout', 'Calore reso', C.red], ['pout', 'Freddo reso', C.blue]],
  tp: [['tout', 'Esterna', C.grey, '°'], ['prod', 'Mandata DG1', C.purple, '°'], ['buf', 'Accumulo', C.heat, '°'],
       ['sg2', 'Mandata SG2', C.green, '°'], ['dhw', 'ACS', C.dhw, '°'], ['gret', 'Sonde', C.ground, '°']]
};
const RANGES = [[6, '6 ore'], [24, '24 ore'], [72, '3 giorni'], [168, '7 giorni']];

const ramp = (stops, v) => {
  if (v <= stops[0][0]) return `rgb(${stops[0][1]})`;
  for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) {
    const [a, ca] = stops[i - 1], [b, cb] = stops[i], f = (v - a) / (b - a);
    return `rgb(${ca.map((c, j) => Math.round(c + (cb[j] - c) * f))})`;
  }
  return `rgb(${stops[stops.length - 1][1]})`;
};
// one pastel scale for every fluid: sonde (~5 °C) blue … ACS (~60 °C) red
const TSCALE = [[5, [62, 108, 184]], [12, [98, 144, 210]], [18, [142, 180, 226]], [24, [196, 218, 238]], [27, [238, 206, 202]], [32, [230, 172, 166]], [38, [220, 134, 126]], [50, [208, 96, 88]], [60, [194, 62, 56]]];
const tcol = t => t == null || isNaN(t) ? '#48484a' : ramp(TSCALE, t);
// readable text on a fill: dark on the pale middle of the scale, white elsewhere
const ink = c => { const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(String(c).replace(/ /g, '')); if (!m) return '#f5f5f7'; const [r, g, b] = m.slice(1).map(Number); return (0.299 * r + 0.587 * g + 0.114 * b) > 170 ? '#1c1c1e' : '#f5f5f7'; };
const loadcol = f => ramp([[0, [146, 198, 158]], [.45, [218, 203, 132]], [.7, [226, 166, 118]], [1, [214, 122, 116]]], f);
const num = (v, d) => v == null || isNaN(v) ? '–' : v.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
const pw = v => v == null ? '–' : v >= 1000 ? num(v / 1000, 2) + ' kW' : Math.round(v) + ' W';
const two = n => String(n).padStart(2, '0');
const isoDay = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

const CSS = `
:host{display:block;max-width:1180px;margin:0 auto;--f:-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","Inter","Helvetica Neue",Roboto,sans-serif;}
ha-card{--bg:#000;--tx:#f5f5f7;--g1:#1c1c1e;--g2:#2c2c2e;--g3:#3a3a3c;--g4:#48484a;--mut:#8e8e93;--mut2:#636366;--pipe:#3f3f43;--coil:#3f3f43;--e1:#5a4330;--e2:#2b2118;--tip:rgba(44,44,46,.92);--sh:rgba(0,0,0,.45);--cs:dark;--offc:#e5e5ea;--offt:#1c1c1e}
ha-card.light{--bg:#f2f2f7;--tx:#1c1c1e;--g1:#fff;--g2:#e5e5ea;--g3:#d1d1d6;--g4:#c7c7cc;--mut:#6e6e73;--mut2:#8e8e93;--pipe:#d1d1d6;--coil:#c7c7cc;--e1:#c9ad88;--e2:#efe6d8;--tip:rgba(255,255,255,.94);--sh:rgba(0,0,0,.12);--cs:light;--offc:#8e8e93;--offt:#fff}
ha-card{display:block;overflow:hidden;background:var(--bg);color:var(--tx);border:none;border-radius:28px;font-family:var(--f);padding:22px;-webkit-font-smoothing:antialiased;letter-spacing:-.1px}
.hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:18px}
.hd .t{margin-right:auto}
.hd h2{margin:0;font-size:28px;font-weight:700;letter-spacing:-.6px;line-height:1.1}
.hd p{margin:3px 0 0;font-size:15px;color:var(--mut)}
.wx{text-align:right;cursor:pointer;margin-left:8px}
.wx b{display:block;font-size:30px;font-weight:300;letter-spacing:-.8px;line-height:1}
.wx small{font-size:12px;color:var(--mut)}
.chip{font-size:13px;font-weight:500;padding:6px 12px;border-radius:999px;background:var(--g1);color:var(--tx);cursor:pointer}
.chip.htr{display:none;background:rgba(214,131,124,.2);color:#e5a39d}
.chip.htr.on{display:inline-block}
.grp{background:var(--g1);border-radius:20px;padding:14px 18px 16px;margin-bottom:12px}
.grp h4{margin:0 0 10px;font-size:13px;font-weight:600;color:var(--mut)}
.q{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.q div{cursor:pointer;padding:0 12px;border-left:.5px solid var(--g3)}
.q div:first-child{padding-left:0;border-left:0}
.q small{display:block;font-size:12.5px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.q b{display:block;font-size:24px;font-weight:600;letter-spacing:-.6px;margin-top:2px}
.q b span{font-size:14px;font-weight:500;color:var(--mut);margin-left:3px;letter-spacing:0}
.seg{position:relative;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px;background:var(--g1);border-radius:12px;padding:3px;margin-bottom:12px}
.seg div{display:flex;align-items:center;justify-content:center;gap:7px;padding:8px 6px;border-radius:9px;font-size:13.5px;font-weight:500;color:var(--mut);transition:background .35s,color .35s,box-shadow .35s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.seg div i{width:7px;height:7px;border-radius:50%;background:var(--c);flex:none;opacity:.7}
.seg div.on{color:var(--t,#1c1c1e);background:var(--c);box-shadow:0 3px 8px var(--sh)}
.seg div.on i{background:var(--t,#1c1c1e);opacity:.7}
.alarm{display:none;margin:0 0 12px;padding:11px 16px;border-radius:14px;background:rgba(255,69,58,.15);color:#ff6961;font-size:14px;cursor:pointer}
.alarm.on{display:block}
.panel{background:var(--g1);border-radius:20px;overflow:hidden;margin-bottom:12px}
svg{display:block;width:100%;height:auto}
svg text{font-family:var(--f);fill:var(--tx)}
.l{font-size:13px;fill:var(--mut)}
.gl{fill:rgba(235,235,245,.6)}
.gv{fill:#fff;font-weight:600;letter-spacing:-.2px}
.vm{fill:var(--tx);font-size:13px;font-weight:600}
.demo{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 12px;font-size:12.5px;color:var(--mut)}
.demo button{font:500 12.5px var(--f);color:var(--tx);background:var(--g1);border:0;border-radius:999px;padding:7px 12px;cursor:pointer}
.demo button.on{background:var(--tx);color:var(--bg)}
.v{font-size:21px;font-weight:600;letter-spacing:-.4px}
.vs{font-size:16px;font-weight:600}
.light .flow{filter:saturate(1.5) brightness(.82)}
.light .chip.htr{color:#b5453d;background:rgba(214,131,124,.22)}
.h{cursor:pointer}
.pipe{fill:none;stroke-width:6;stroke-linecap:round;stroke-linejoin:round;stroke:var(--pipe)}
.flow{fill:none;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:2 10;opacity:0;transition:opacity .6s}
.flow.on{opacity:1;animation:dash 1.6s linear infinite}
.flow.rev.on{animation-direction:reverse}
@keyframes dash{to{stroke-dashoffset:-24}}
.rot{transform-box:fill-box;transform-origin:center}
.rot.on{animation:spin var(--spd,14s) linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.rg{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 10px}
.rg .seg{margin:0;grid-template-columns:repeat(4,auto);flex:none}
.rg .seg div{padding:6px 12px;font-size:13px;cursor:pointer}
.rg .seg div.on{background:var(--g4);color:var(--tx)}
.nav{display:flex;align-items:center;gap:6px;margin-left:auto}
.nav button,.nav input{font:500 13px var(--f);color:var(--tx);background:var(--g1);border:0;border-radius:10px;height:34px;padding:0 12px;cursor:pointer;color-scheme:var(--cs)}
.nav button:hover,.nav input:hover{background:var(--g2)}
.nav button:disabled{opacity:.35;cursor:default}
.nav .now{color:#0a84ff}
.nav span{font-size:13px;color:var(--mut);margin-right:4px}
.ch{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.cc{position:relative;background:var(--g1);border-radius:20px;padding:14px 16px 10px}
.cc h3{margin:0;font-size:16px;font-weight:600;letter-spacing:-.2px}
.ex{position:absolute;top:10px;right:10px;width:30px;height:30px;border:0;border-radius:50%;background:var(--g2);color:var(--mut);display:grid;place-items:center;cursor:pointer;padding:0;transition:background .2s}
.ex:hover{background:var(--g3)}
.ex svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;cursor:pointer}
.cc.big .ex path{d:path("M13.5 6.5h-4v-4M2.5 9.5h4v4M9.5 6.5 14 2M6.5 9.5 2 14")}
.scrim{position:fixed;inset:0;background:rgba(0,0,0,.45);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);z-index:9;opacity:0;pointer-events:none;transition:opacity .25s}
.scrim.on{opacity:1;pointer-events:auto}
.cc.big{position:fixed;z-index:10;top:max(24px,env(safe-area-inset-top));bottom:max(24px,env(safe-area-inset-bottom));left:max(24px,env(safe-area-inset-left));right:max(24px,env(safe-area-inset-right));max-width:1400px;margin:auto;display:flex;flex-direction:column;padding:18px 20px 14px;box-shadow:0 20px 60px rgba(0,0,0,.4);animation:pop .25s ease}
.cc.big h3{font-size:20px}
.cc.big .tip{top:96px}
.cc.big .lg{font-size:13px;margin:8px 48px 8px 0}
.cc.big svg{flex:1;min-height:0;width:100%}
.cc.big svg text{font-size:12px}
@keyframes pop{from{transform:scale(.96);opacity:0}to{transform:none;opacity:1}}
@media (max-width:700px){.cc.big{top:max(12px,env(safe-area-inset-top));bottom:max(12px,env(safe-area-inset-bottom));left:8px;right:8px;padding:14px 12px 10px}}
.lg{display:flex;flex-wrap:wrap;gap:4px 12px;margin:6px 0 4px;font-size:12px;color:var(--mut)}
.lg span{display:flex;align-items:center;gap:5px;cursor:pointer}
.lg i{width:8px;height:8px;border-radius:50%}
.cc svg{touch-action:pan-y;cursor:crosshair}
.cc svg text{font-size:10.5px;fill:var(--mut2)}
.empty{font-size:13px;fill:var(--mut2)}
.tip{position:absolute;top:46px;pointer-events:none;background:var(--tip);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border-radius:12px;padding:8px 11px;font-size:12px;min-width:132px;opacity:0;transition:opacity .15s;box-shadow:0 8px 24px var(--sh);z-index:2}
.tip.on{opacity:1}
.tip b{display:block;font-size:12px;font-weight:600;margin-bottom:4px;color:var(--tx)}
.tip div{display:flex;align-items:center;gap:6px;color:var(--mut);line-height:1.55}
.tip div i{width:7px;height:7px;border-radius:50%}
.tip div em{font-style:normal;color:var(--tx);margin-left:auto;padding-left:10px;font-variant-numeric:tabular-nums}
@media (max-width:700px){.q{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:12px}.q div:nth-child(3){padding-left:0;border-left:0}.ch{grid-template-columns:minmax(0,1fr)}.seg div{font-size:12px}.nav{margin-left:0}}
.mob .seg#seg{grid-template-columns:repeat(2,minmax(0,1fr))}
.mob .seg#seg div{font-size:14px;padding:10px 6px}
.mob{padding:16px}
.mob .hd h2{font-size:24px}
.mob .hd{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px 6px;align-items:center}
.mob .hd .t{grid-row:1/3;grid-column:1;margin:0}
.mob .hd .wx{grid-row:1;grid-column:2/4;justify-self:end;text-align:right}
.mob .hd .chip{grid-row:2;font-size:12px;padding:5px 10px}
.mob .hd .chip.htr{grid-column:2}
.mob .hd #season{grid-column:3}
.mob .hd p{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rlab{white-space:nowrap}
.mob .q small{white-space:normal;line-height:1.25;flex:1}
.mob .q div{display:flex;flex-direction:column}
.mob .nav{flex-wrap:wrap}
@media (prefers-reduced-motion:reduce){.flow.on,.rot.on{animation:none}}
`;

const coil = (x, w, y0, y1) => {
  const l = x + 11, r = x + w - 11, h = y1 - y0, zones = [[0, .3], [.42, .8], [.9, 1]];
  let g = `<g fill="none" style="stroke:var(--coil)" stroke-width="2" stroke-linecap="round">`;
  for (const [a, b] of zones) for (let yy = y0 + a * h; yy <= y0 + b * h + .1; yy += 6) g += `<rect x="${l}" y="${yy - 1.6}" width="${r - l}" height="3.2" rx="1.6"/>`;
  g += `<path d="M${l} ${y0 + .3 * h}L${r} ${y0 + .36 * h}L${l} ${y0 + .42 * h}M${l} ${y0 + .8 * h}L${r} ${y0 + .85 * h}L${l} ${y0 + .9 * h}"/>`;
  for (const yy of [y0, y1]) g += `<rect x="${l}" y="${yy - 1.6}" width="${r - l}" height="3.2" rx="1.6"/>`;
  return g + `<path d="M${x} ${y0}H${l}M${x} ${y1}H${l}" stroke-width="3"/></g>`;
};
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ring = (cx, cy, r, sw, r2, fs, sz, lt) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" style="stroke:var(--g3)" stroke-width="${sw}"/>
 <circle id="arc" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#8fc79a" stroke-width="${sw}" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100" transform="rotate(135 ${cx} ${cy})" style="transition:stroke-dasharray .8s,stroke .8s"/>
 <g id="rot" class="rot"><circle cx="${cx}" cy="${cy}" r="${r2}" fill="none" style="stroke:var(--g4)" stroke-width="1" stroke-dasharray="1 9"/></g>
 <text x="${cx}" y="${cy + fs * .2}" text-anchor="middle" style="font-size:${fs}px;font-weight:300;letter-spacing:-1px" id="v_cop">–</text>
 <text x="${cx}" y="${cy + fs * .2 + Math.max(11, fs * .55)}" text-anchor="middle" class="l" style="font-size:${Math.max(9, Math.min(13, fs * .32))}px" id="v_copl">COP</text>`;
const photoImg = (url, x, y, w, h) => `<image href="${esc(url)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
// text column on the white front, left of the logo; rows = [label, id, value font size]
const stack = (cx, rows) => rows.map(([y, cls, fs, id, txt]) => `<text x="${cx}" y="${y}" text-anchor="middle" class="${cls}" style="font-size:${fs}px"${id ? ` id="${id}"` : ''}>${txt || '–'}</text>`).join('');
const photo = (url, x, y, w, h, r, id) => `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/></clipPath><image href="${esc(url)}" x="${x}" y="${y - h * .04}" width="${w}" height="${h * 1.08}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${id})"/>`;
const glass = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="rgba(28,28,30,.74)"/>`;
const pump = (x, y, id, rot = 0) => `<g id="${id}" transform="rotate(${rot} ${x} ${y})"><circle cx="${x}" cy="${y}" r="13" style="fill:var(--g2);stroke:var(--g4)" stroke-width="1.5"/><path class="pumptri" d="M${x - 5} ${y - 7}L${x + 8} ${y}L${x - 5} ${y + 7}Z" fill="#636366"/></g>`;

const SVG = (ph) => `
<svg viewBox="0 0 960 446" role="img" aria-label="Schema della pompa di calore">
<defs>
 <linearGradient id="ea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--e1)"/><stop offset="1" style="stop-color:var(--e2)"/></linearGradient>
 <linearGradient id="hp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--g3)"/><stop offset="1" style="stop-color:var(--g2)"/></linearGradient>
 <linearGradient id="gl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".10"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
 <clipPath id="cd"><rect x="742" y="24" width="78" height="176" rx="26"/></clipPath>
 <clipPath id="cb"><rect x="742" y="262" width="78" height="130" rx="26"/></clipPath>
</defs>

<!-- terreno con 2 sonde in parallelo -->
<rect x="0" y="292" width="320" height="138" fill="url(#ea)"/>
<g class="h" data-k="gret">
 <text x="28" y="44" class="l">Sonde geotermiche</text>
 <text x="28" y="84" class="v" id="v_gret">–</text><text x="28" y="102" class="l">dal terreno</text>
 <text x="150" y="84" class="v" id="v_gsup">–</text><text x="150" y="102" class="l">al terreno</text>
 <text x="28" y="134" class="l" id="v_gmeta">–</text>
</g>
<path class="pipe" d="M366 220H84V408a14 14 0 0 0 28 0V250"/>
<path class="pipe" d="M204 220V408a14 14 0 0 0 28 0V250"/>
<path class="pipe" d="M112 250H366"/>
<g id="gflows">
 <path class="flow" d="M366 220H84V408a14 14 0 0 0 28 0V250H366"/>
 <path class="flow" d="M204 220V408a14 14 0 0 0 28 0V250"/>
</g>
<g class="h" data-k="gpump">${pump(300, 220, 'gp', 180)}<text x="300" y="182" text-anchor="middle" class="l">Captazione</text><text x="300" y="199" text-anchor="middle" class="vm" id="v_gpump">–</text></g>

<!-- tubi di produzione: disegnati prima, così entrano sotto la macchina -->
<path class="pipe" d="M588 76H742" opacity=".8"/>
<path class="pipe" d="M588 140H700"/>
<path class="pipe" d="M700 140V76"/>
<path class="pipe" d="M700 140V294H742"/>
<path class="pipe" d="M742 174H672V204H588" opacity=".55"/>
<path class="pipe" d="M742 360H672V204" opacity=".55"/>
<path class="flow" id="f_htr" d="M588 76H742"/>
<path class="flow" id="f_main" d="M588 140H700"/>
<path class="flow" id="f_dhw" d="M700 140V76H742"/>
<path class="flow" id="f_buf" d="M700 140V294H742"/>
<path class="flow" id="f_dhwr" d="M742 174H672V204" opacity=".6"/>
<path class="flow" id="f_bufr" d="M742 360H672V204" opacity=".6"/>
<path class="flow" id="f_ret" d="M672 204H588" opacity=".6"/>

<!-- pompa di calore -->
<g class="h" data-k="pin">${ph ? `
 <rect x="352" y="16" width="250" height="404" fill="transparent"/>
 ${photoImg(ph, 358, 16, 239, 404)}
 <rect x="383.7" y="78" width="108" height="320" rx="20" fill="rgba(44,44,46,.55)" stroke="rgba(255,255,255,.1)"/>
 ${ring(437.7, 128, 36, 5, 29, 26, 'l')}
 ${stack(437.7, [[190, 'gl', 11, '', 'Compressore'], [207, 'gv', 15, 'v_cmp'], [222, 'gl', 11, 'v_rpmn'], [246, 'gl', 11, '', 'Assorbita'], [263, 'gv', 15, 'v_pin'], [285, 'gl', 11, '', 'Resa'], [302, 'gv', 15, 'v_pout'], [324, 'gl', 11, '', 'Produzione'], [341, 'gv', 15, 'v_pv'], [362, 'gl', 11, '', 'Ritorno'], [379, 'gv', 15, 'v_rv']])}` : `
 <rect x="352" y="28" width="250" height="374" rx="30" fill="url(#hp)"/>
 <rect x="352" y="28" width="250" height="374" rx="30" fill="url(#gl)"/>
 <text x="477" y="60" text-anchor="middle" class="l" id="v_name">ecoGEO</text>
 ${ring(477, 160, 72, 8, 58, 46, 'l')}
 <text x="477" y="258" text-anchor="middle" class="l" id="v_rpm">–</text>
 <text x="380" y="304" class="l">Assorbita</text><text x="380" y="330" class="v" id="v_pin">–</text>
 <text x="574" y="304" class="l" text-anchor="end">Resa</text><text x="574" y="330" class="v" text-anchor="end" id="v_pout">–</text>
 <text x="477" y="378" text-anchor="middle" class="l" id="v_prod">–</text>`}
</g>

<!-- produzione: HTR in alto, mandata al centro, ritorni in basso -->
<g class="h" data-k="ppump">${pump(626, 140, 'pp')}<text x="632" y="104" text-anchor="middle" class="l">Produzione</text><text x="632" y="121" text-anchor="middle" class="vm" id="v_ppump">–</text></g>
<g>
 <circle cx="700" cy="140" r="11" style="fill:var(--g2);stroke:var(--g4)" stroke-width="1.5"/>
 <path id="v3dn" d="M700 140L694 130H706Z" fill="#636366"/>
 <path id="v3up" d="M700 140L694 150H706Z" fill="#636366"/>
</g>
<text x="614" y="68" class="l" style="font-size:11px" id="t_htr">HTR</text>
<path class="pipe" d="M800 300H852"/>
<path class="flow" id="f_sg2" d="M820 300H852"/>
<path class="pipe" d="M852 360H800" opacity=".55"/>
<path class="flow" id="f_sg2r" d="M852 360H820" opacity=".6"/>
<!-- ACS con serpentino (in alto) -->
<g class="h" data-k="dhw">
 <rect x="742" y="24" width="78" height="176" rx="26" style="fill:var(--g2)"/>
 <rect id="dl" x="742" y="24" width="78" height="176" clip-path="url(#cd)" fill="#48484a" opacity=".9" style="transition:fill 1s"/>
 <rect x="742" y="24" width="78" height="176" rx="26" fill="url(#gl)"/>
 ${coil(742, 78, 76, 174)}
 <text x="781" y="131" text-anchor="middle" class="vs" style="font-size:19px" id="v_dhw">–</text>
 <text x="781" y="220" text-anchor="middle" class="l">ACS</text>
 <text x="781" y="236" text-anchor="middle" class="l" id="v_dhwsp">–</text>
</g>
<!-- accumulo tecnico (in basso) -->
<g class="h" data-k="bufh" id="g_buf">
 <rect x="742" y="262" width="78" height="130" rx="26" style="fill:var(--g2)"/>
 <rect id="bl" x="742" y="262" width="78" height="130" clip-path="url(#cb)" fill="#48484a" opacity=".9" style="transition:fill 1s"/>
 <rect x="742" y="262" width="78" height="130" rx="26" fill="url(#gl)"/>
 <text x="781" y="334" text-anchor="middle" class="vs" style="font-size:19px" id="v_buf">–</text>
 <text x="781" y="412" text-anchor="middle" class="l">Accumulo</text>
 <text x="781" y="428" text-anchor="middle" class="l" id="v_bufsp">–</text>
</g>
<!-- radiante SG2 -->
<g class="h" data-k="sg2">
 <rect x="852" y="228" width="96" height="170" rx="22" style="fill:var(--g2)"/>
 <text x="900" y="254" text-anchor="middle" class="l">Radiante</text>
 <text x="900" y="290" text-anchor="middle" class="vs" style="font-size:19px" id="v_sg2">–</text>
 <text x="900" y="310" text-anchor="middle" class="l" style="font-size:11.5px" id="v_sg2sp">–</text>
 <path id="floor" d="M866 350q8-12 17 0t17 0t17 0t17 0" fill="none" style="stroke:var(--g4)" stroke-width="2.5" stroke-linecap="round"/>
 <path d="M864 364h72" style="stroke:var(--g4)" stroke-width="2" stroke-linecap="round"/>
 <text x="900" y="386" text-anchor="middle" class="l" style="font-size:11.5px" id="v_valve">–</text>
</g>
</svg>`;

const SVG_M = (ph) => `
<svg viewBox="0 0 400 660" role="img" aria-label="Schema della pompa di calore">
<defs>
 <linearGradient id="ea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--e1)"/><stop offset="1" style="stop-color:var(--e2)"/></linearGradient>
 <linearGradient id="hp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--g3)"/><stop offset="1" style="stop-color:var(--g2)"/></linearGradient>
 <linearGradient id="gl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".10"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
 <clipPath id="cd"><rect x="300" y="14" width="70" height="126" rx="22"/></clipPath>
 <clipPath id="cb"><rect x="300" y="186" width="70" height="96" rx="22"/></clipPath>
</defs>
<!-- produzione: HTR in alto, mandata al centro, ritorni in basso -->
<path class="pipe" d="M212 40H300" opacity=".8"/>
<path class="pipe" d="M212 92H276"/>
<path class="pipe" d="M276 92V40"/>
<path class="pipe" d="M276 92V212H300"/>
<path class="pipe" d="M300 118H262V170H212" opacity=".55"/>
<path class="pipe" d="M300 256H262V170" opacity=".55"/>
<path class="flow" id="f_htr" d="M212 40H300"/>
<path class="flow" id="f_main" d="M212 92H276"/>
<path class="flow" id="f_dhw" d="M276 92V40H300"/>
<path class="flow" id="f_buf" d="M276 92V212H300"/>
<path class="flow" id="f_dhwr" d="M300 118H262V170" opacity=".6"/>
<path class="flow" id="f_bufr" d="M300 256H262V170" opacity=".6"/>
<path class="flow" id="f_ret" d="M262 170H212" opacity=".6"/>
<g class="h" data-k="ppump">${pump(246, 92, 'pp')}<text x="246" y="66" text-anchor="middle" class="l" style="font-size:10px">Produzione</text><text x="246" y="78" text-anchor="middle" class="vm" style="font-size:11px" id="v_ppump">–</text></g>
<g><circle cx="276" cy="92" r="9" style="fill:var(--g2);stroke:var(--g4)" stroke-width="1.5"/>
 <path id="v3dn" d="M276 92L271 84H281Z" fill="#636366"/><path id="v3up" d="M276 92L271 100H281Z" fill="#636366"/></g>
<text x="232" y="34" class="l" style="font-size:10.5px" id="t_htr">HTR</text>
<!-- radiante: mandata dall'accumulo e ritorno all'accumulo -->
<path class="pipe" d="M370 226H394V390H380"/>
<path class="flow" id="f_sg2" d="M370 226H394V390H380"/>
<path class="pipe" d="M380 350H386V256H370" opacity=".55"/>
<path class="flow" id="f_sg2r" d="M380 350H386V256H370" opacity=".6"/>
<!-- pompa di calore -->
<g class="h" data-k="pin">${ph ? `
 <rect x="20" y="14" width="210" height="300" fill="transparent"/>
 ${photoImg(ph, 36, 14, 178, 300)}
 <rect x="57.4" y="61" width="76" height="249" rx="16" fill="rgba(44,44,46,.55)" stroke="rgba(255,255,255,.1)"/>
 ${ring(95.4, 96, 24, 4, 19, 18, 'm')}
 ${stack(95.4, [[137, 'gl', 9, '', 'Compressore'], [150, 'gv', 12, 'v_cmp'], [162, 'gl', 9, 'v_rpmn'], [183, 'gl', 9, '', 'Assorbita'], [196, 'gv', 12, 'v_pin'], [216, 'gl', 9, '', 'Resa'], [229, 'gv', 12, 'v_pout'], [250, 'gl', 9, '', 'Produzione'], [263, 'gv', 12, 'v_pv'], [284, 'gl', 9, '', 'Ritorno'], [297, 'gv', 12, 'v_rv']])}` : `
 <rect x="20" y="20" width="210" height="282" rx="28" fill="url(#hp)"/>
 <rect x="20" y="20" width="210" height="282" rx="28" fill="url(#gl)"/>
 <text x="125" y="46" text-anchor="middle" class="l" style="font-size:12px" id="v_name">ecoGEO</text>
 ${ring(125, 128, 58, 7, 47, 38, 'm')}
 <text x="125" y="208" text-anchor="middle" class="l" style="font-size:11.5px" id="v_rpm">–</text>
 <text x="38" y="236" class="l" style="font-size:12px">Assorbita</text><text x="38" y="258" class="v" style="font-size:19px" id="v_pin">–</text>
 <text x="212" y="236" class="l" style="font-size:12px" text-anchor="end">Resa</text><text x="212" y="258" class="v" style="font-size:19px" text-anchor="end" id="v_pout">–</text>
 <text x="125" y="288" text-anchor="middle" class="l" style="font-size:11px" id="v_prod">–</text>`}
</g>
<!-- ACS (in alto, 265 l) -->
<g class="h" data-k="dhw">
 <rect x="300" y="14" width="70" height="126" rx="22" style="fill:var(--g2)"/>
 <rect id="dl" x="300" y="14" width="70" height="126" clip-path="url(#cd)" fill="#48484a" opacity=".9" style="transition:fill 1s"/>
 <rect x="300" y="14" width="70" height="126" rx="22" fill="url(#gl)"/>
 ${coil(300, 70, 40, 118)}
 <text x="335" y="82" text-anchor="middle" class="vs" style="font-size:16px" id="v_dhw">–</text>
 <text x="335" y="156" text-anchor="middle" class="l" style="font-size:11px">ACS</text>
 <text x="335" y="170" text-anchor="middle" class="l" style="font-size:10.5px" id="v_dhwsp">–</text>
</g>
<!-- accumulo (in basso, 200 l) -->
<g class="h" data-k="bufh" id="g_buf">
 <rect x="300" y="186" width="70" height="96" rx="22" style="fill:var(--g2)"/>
 <rect id="bl" x="300" y="186" width="70" height="96" clip-path="url(#cb)" fill="#48484a" opacity=".9" style="transition:fill 1s"/>
 <rect x="300" y="186" width="70" height="96" rx="22" fill="url(#gl)"/>
 <text x="335" y="240" text-anchor="middle" class="vs" style="font-size:16px" id="v_buf">–</text>
 <text x="335" y="298" text-anchor="middle" class="l" style="font-size:11px">Accumulo</text>
 <text x="335" y="312" text-anchor="middle" class="l" style="font-size:10.5px" id="v_bufsp">–</text>
</g>
<!-- radiante -->
<g class="h" data-k="sg2">
 <rect x="236" y="330" width="144" height="196" rx="22" style="fill:var(--g2)"/>
 <text x="308" y="358" text-anchor="middle" class="l" style="font-size:12px">Radiante</text>
 <text x="308" y="396" text-anchor="middle" class="vs" style="font-size:16px" id="v_sg2">–</text>
 <text x="308" y="424" text-anchor="middle" class="l" style="font-size:11.5px" id="v_sg2sp">–</text>
 <text x="308" y="446" text-anchor="middle" class="l" style="font-size:11.5px" id="v_valve">–</text>
 <path id="floor" d="M280 484q7-11 14 0t14 0t14 0t14 0" fill="none" style="stroke:var(--g4)" stroke-width="2.5" stroke-linecap="round"/>
 <path d="M276 500h64" style="stroke:var(--g4)" stroke-width="2" stroke-linecap="round"/>
</g>
<!-- sonde: mandata a sinistra con la pompa subito sotto la PDC, ritorno a destra, sonde lunghe -->
<rect x="0" y="532" width="400" height="128" fill="url(#ea)"/>
<path class="pipe" d="M40 318V556H150V642a11 11 0 0 0 22 0V540H70V318"/>
<path class="pipe" d="M90 556V642a11 11 0 0 0 22 0V540"/>
<g id="gflows">
 <path class="flow" d="M40 318V556H150V642a11 11 0 0 0 22 0V540H70V318"/>
 <path class="flow" d="M90 556V642a11 11 0 0 0 22 0V540"/>
</g>
<g class="h" data-k="gpump">${pump(40, 344, 'gp', 90)}<text x="86" y="341" class="l" style="font-size:10.5px">Captazione</text><text x="86" y="355" class="vm" style="font-size:11.5px" id="v_gpump">–</text></g>
<g class="h" data-k="gret">
 <text x="86" y="390" class="l" style="font-size:12px">Sonde</text>
 <text x="86" y="418" class="v" style="font-size:19px" id="v_gret">–</text><text x="86" y="433" class="l" style="font-size:11px">dal terreno</text>
 <text x="160" y="418" class="v" style="font-size:19px" id="v_gsup">–</text><text x="160" y="433" class="l" style="font-size:11px">al terreno</text>
 <text x="86" y="462" class="l" style="font-size:11px" id="v_gmeta">–</text>
 <text x="86" y="479" class="l" style="font-size:11px" id="v_gpr">–</text>
</g>
</svg>`;

// simulated states for the test buttons (config: demo: true); temperatures and powers are typical values
const DEMO = {
  heat: { label: 'Riscaldamento', mode: 'heating', season: 'winter', pin: 560, pout: 3700, cop: 6.6, rpm: 2400, gpump: 70, ppump: 85, gret: 10.8, gsup: 7.6, prod: 29.6, pret: 25.8, bufh: 27.8, dhw: 46.5, valve: 52, sg2: 26.6 },
  htr: { label: 'Riscaldamento + HTR', mode: 'heating_htr', htr: 1, season: 'winter', pin: 1310, pout: 4500, cop: 3.4, rpm: 3600, gpump: 80, ppump: 90, gret: 10.2, gsup: 6.4, prod: 30.2, pret: 26.1, bufh: 28.4, dhw: 53.2, valve: 50, sg2: 26.8 },
  dhw: { label: 'ACS', mode: 'dhw', season: 'winter', pin: 1480, pout: 4900, cop: 3.3, rpm: 4200, gpump: 74, ppump: 87, gret: 10.4, gsup: 6.9, prod: 52.1, pret: 45.3, bufh: 26.2, dhw: 44.2, valve: 48, sg2: 26.0 },
  cool: { label: 'Raffrescamento', mode: 'cooling', season: 'summer', pin: 610, pout: 3900, eer: 6.4, cop: 0, rpm: 2100, gpump: 65, ppump: 80, gret: 19.1, gsup: 22.4, prod: 16.8, pret: 19.4, bufc: 17.6, dhw: 49.1, valve: 55, sg2: 19.2 },
  coolhtr: { label: 'Raffrescamento + HTR', mode: 'cooling', htr: 1, season: 'summer', pin: 1180, pout: 4100, eer: 3.5, cop: 0, rpm: 4300, gpump: 70, ppump: 82, gret: 20.3, gsup: 24.1, prod: 16.2, pret: 19.0, bufc: 17.9, dhw: 51.6, valve: 58, sg2: 19.0 },
  legio: { label: 'Antilegionella', mode: 'dhw', season: 'winter', pin: 1900, pout: 5200, cop: 2.7, rpm: 6000, gpump: 85, ppump: 95, gret: 9.8, gsup: 5.6, prod: 63.0, pret: 57.5, bufh: 25.0, dhw: 60.2, valve: 46, sg2: 25.8 },
  off: { label: 'Ferma', mode: 'off', season: 'winter', pin: 0, pout: 0, cop: 0, rpm: 0, gpump: 0, ppump: 30, gret: 13.3, gsup: 12.2, prod: 24.5, pret: 24.4, bufh: 23.4, dhw: 46.9, valve: 66.9, sg2: 24.4 }
};

class EcoforestPdcCard extends HTMLElement {
  setConfig(c) {
    this._c = Object.assign({ prefix: 'sensor.c_t_ecoforest_ecogeo_1_9_', title: 'Pompa di calore', subtitle: 'Ecoforest ecoGEO 1-9 HTR', hours: 24, max_rpm: 9000 }, c || {});
    this._built = false; this._hist = null; this._last = 0; this._hours = +this._c.hours || 24; this._end = null;
  }
  static getStubConfig() { return {}; }
  getCardSize() { return 14; }
  getGridOptions() { return { columns: 12, min_columns: 6 }; }
  connectedCallback() { this._tm = setInterval(() => { if (!this._end) this._load(true); }, 300000); }
  disconnectedCallback() { clearInterval(this._tm); if (this._tapOut) { window.removeEventListener('pointerdown', this._tapOut, true); this._tapOut = null; } if (this._esc) window.removeEventListener('keydown', this._esc); if (this._close) this._close(); }

  _ph() { return this._c.image || null; }
  _id(k) { return this._c.prefix + K[k]; }
  _s(k) { const d = this._demo && DEMO[this._demo]; if (d && k in d) return { state: String(d[k]) }; return this._hass && this._hass.states[this._id(k)]; }
  _n(k) { const s = this._s(k); const v = s ? parseFloat(s.state) : NaN; return isNaN(v) ? null : v; }
  _f(k, d = 1, u = '') { const v = this._n(k); return v == null ? '–' : num(v, d) + u; }
  _summer() { return (this._s('season') || {}).state === 'summer'; }

  _build() {
    const r = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const q = (id, k, l) => `<div data-k="${k}"><small>${l}</small><b id="${id}">–</b></div>`;
    r.innerHTML = `<style>${CSS}</style><ha-card>
      <div class="hd"><div class="t"><h2 id="ttl"></h2><p id="sub"></p></div>
        <span class="chip htr" id="htr">HTR attivo</span>
        <span class="chip" data-k="season" id="season">–</span>
        <div class="wx" data-k="tout"><small>Esterna</small><b id="tout">–</b></div></div>
      <div class="grp"><h4>Riepilogo annuale</h4><div class="q">
        ${q('s1', 'spfy', 'SPF')}${q('s2', 'ely', 'Energia assorbita')}${q('s3', 'heaty', 'Calore reso')}${q('s4', 'cooly', 'Freddo reso')}</div></div>
      <div class="seg" id="seg">
        <div data-m="dhw" style="--c:#cf5c54;--t:#fff"><i></i>ACS</div>
        <div data-m="heat" style="--c:#eaa59d"><i></i>Riscaldamento</div>
        <div data-m="cool" style="--c:#a9c8ec"><i></i>Raffrescamento</div>
        <div data-m="off" style="--c:var(--offc);--t:var(--offt)"><i></i><span id="offl">Ferma</span></div></div>
      ${this._c.demo ? `<div class="demo" id="demo">Prova: ${[['', 'Dati reali'], ...Object.entries(DEMO).map(([k, v]) => [k, v.label])].map(([k, l]) => `<button data-d="${k}" class="${k ? '' : 'on'}">${l}</button>`).join('')}</div>` : ''}
      <div class="alarm" id="alarm" data-k="alarm">La pompa di calore segnala un allarme. Controlla il monitor.</div>
      <div class="panel" id="panel">${SVG(this._ph())}</div>
      <div class="grp"><h4>Questo mese</h4><div class="q">
        ${q('k1', 'spfm', 'SPF del mese')}${q('k4', 'elm', 'Energia assorbita nel mese')}${q('k3', 'heatm', 'Calore reso nel mese')}${q('k2', 'coolm', 'Freddo reso nel mese')}</div></div>
      <div class="rg"><div class="seg" id="rng">${RANGES.map(([h, l]) => `<div data-h="${h}">${l}</div>`).join('')}</div>
        <div class="nav"><span id="rlab"></span><button id="prev" aria-label="Periodo precedente">‹</button><input type="date" id="day" aria-label="Giorno"><button id="next" aria-label="Periodo successivo">›</button><button id="now" class="now">Adesso</button></div></div>
      <div class="ch">
        <div class="cc" data-c="c_pw"><h3>Potenze</h3><button class="ex" aria-label="Ingrandisci"><svg viewBox="0 0 16 16"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9"/></svg></button><div class="lg" id="lg_pw"></div><svg id="c_pw" viewBox="0 0 400 160"></svg><div class="tip" id="t_pw"></div></div>
        <div class="cc" data-c="c_tp"><h3>Temperature</h3><button class="ex" aria-label="Ingrandisci"><svg viewBox="0 0 16 16"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9"/></svg></button><div class="lg" id="lg_tp"></div><svg id="c_tp" viewBox="0 0 400 160"></svg><div class="tip" id="t_tp"></div></div></div>
      <div class="scrim" id="scrim"></div>
    </ha-card>`;
    const $ = id => r.getElementById(id);
    $('ttl').textContent = this._c.title; $('sub').textContent = this._c.subtitle;
    r.addEventListener('click', e => {
      const el = e.target.closest('[data-k]'); if (!el) return;
      const ev = new Event('hass-more-info', { bubbles: true, composed: true });
      ev.detail = { entityId: this._id(el.dataset.k) };
      this.dispatchEvent(ev);
    });
    const dm = $('demo');
    if (dm) dm.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return;
      this._demo = b.dataset.d || null; this._force = true; dm.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); this.hass = this._hass; });
    $('rng').addEventListener('click', e => { const d = e.target.closest('[data-h]'); if (d) { this._hours = +d.dataset.h; this._load(true); } });
    $('prev').onclick = () => { this._end = new Date((this._end || new Date()) - this._hours * 3600e3); this._load(true); };
    $('next').onclick = () => { const n = new Date(+(this._end || new Date()) + this._hours * 3600e3); this._end = n >= new Date() ? null : n; this._load(true); };
    $('now').onclick = () => { this._end = null; this._load(true); };
    $('day').onchange = e => {
      if (!e.target.value) return;
      const [y, m, d] = e.target.value.split('-').map(Number);
      const end = new Date(y, m - 1, d, 23, 59, 59);
      if (this._hours > 24) this._hours = 24;
      this._end = end >= new Date() ? null : end; this._load(true);
    };
    for (const id of ['c_pw', 'c_tp']) {
      const svg = $(id);
      const mv = e => { const b = svg.getBoundingClientRect(), sc = this._sc && this._sc[id]; this._cursor((e.clientX - b.left) / b.width * (sc ? sc.W : 400), id); };
      svg.addEventListener('pointermove', mv); svg.addEventListener('pointerdown', mv);
      // with a mouse the values follow the pointer; with a finger a tap pins them until you tap elsewhere
      svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') this._cursor(null); });
    }
    if (!this._tapOut) {
      this._tapOut = e => { if (!e.composedPath().some(n => n && n.tagName === 'svg' && (n.id === 'c_pw' || n.id === 'c_tp'))) this._cursor(null); };
      window.addEventListener('pointerdown', this._tapOut, true);
    }
    const close = () => { window.removeEventListener('keydown', this._esc); if (!this._big) return; r.querySelector('.cc.big').classList.remove('big'); $('scrim').classList.remove('on'); this._big = null; this._cursor(null); this._charts(); };
    this._close = close;
    r.querySelectorAll('.cc .ex').forEach(b => b.onclick = e => {
      e.stopPropagation(); const cc = b.closest('.cc'), id = cc.dataset.c;
      if (this._big === id) return close();
      close(); this._big = id; cc.classList.add('big'); window.addEventListener('keydown', this._esc); $('scrim').classList.add('on'); this._cursor(null);
      requestAnimationFrame(() => this._charts());
    });
    $('scrim').onclick = close;
    this._esc = e => { if (e.key === 'Escape') close(); };
    window.addEventListener('resize', () => { if (this._big) this._charts(); });
    this._r = r; this._built = true; this._mob = false;
    this._ro = new ResizeObserver(() => this._layout()); this._ro.observe(r.querySelector('ha-card'));
  }

  _layout() {
    const card = this._r.querySelector('ha-card'), m = card.clientWidth > 0 && card.clientWidth < 620;
    card.classList.toggle('mob', m);
    if (m === this._mob) return;
    this._mob = m; this._r.getElementById('panel').innerHTML = m ? SVG_M(this._ph()) : SVG(this._ph()); this._force = true;
    if (this._hass) this.hass = this._hass;
  }

  _rangeUi() {
    const $ = id => this._r.getElementById(id);
    this._r.querySelectorAll('#rng div').forEach(d => d.classList.toggle('on', +d.dataset.h === this._hours));
    const end = this._end || new Date(), start = new Date(end - this._hours * 3600e3);
    const f = d => d.toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    $('rlab').textContent = this._end ? `${f(start)} – ${f(end)}` : 'In tempo reale';
    $('day').value = isoDay(end); $('day').max = isoDay(new Date());
    $('next').disabled = !this._end; $('now').style.visibility = this._end ? 'visible' : 'hidden';
  }

  async _load(force) {
    if (!this._hass || !this._hass.callWS || !this._r) return;
    if (!force && Date.now() - this._last < 300000) return;
    this._last = Date.now(); this._rangeUi();
    const summer = this._summer();
    this._bufk = summer ? 'bufc' : 'bufh';
    const keys = ['pin', 'pout', 'tout', 'prod', this._bufk, 'sg2', 'dhw', 'gret', 'mode'];
    const end = this._end || new Date(), start = new Date(end - this._hours * 3600e3);
    const req = ++this._req;
    try {
      const res = await this._hass.callWS({ type: 'history/history_during_period', start_time: start.toISOString(), end_time: end.toISOString(),
        entity_ids: keys.map(k => this._id(k)), minimal_response: true, no_attributes: true, significant_changes_only: false });
      if (req !== this._req) return;
      const out = {};
      for (const k of keys) {
        const rows = res[this._id(k)] || [];
        const pts = rows.map(p => [p.lu != null ? p.lu * 1000 : Date.parse(p.last_updated || p.last_changed), p.s ?? p.state]);
        out[k === this._bufk ? 'buf' : k] = k === 'mode' ? pts : pts.map(p => [p[0], parseFloat(p[1])]).filter(p => !isNaN(p[1]));
      }
      this._hist = { t0: +start, t1: +end, d: out }; this._charts();
    } catch (e) { this._hist = { t0: +start, t1: +end, d: {}, err: true }; this._charts(); }
  }

  _chart(id, series, unit) {
    const svg = this._r.getElementById(id), big = this._big === id;
    let W = 400, H = 160;
    if (big) { W = Math.max(300, Math.round(svg.clientWidth)); H = Math.max(160, Math.round(svg.clientHeight)); }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', big ? 'none' : 'xMidYMid meet');
    const L = big ? 40 : 32, R = 4, B = big ? 22 : 18, T = 6, NY = big ? 6 : 3, NX = big ? Math.max(4, Math.min(10, Math.floor(W / 120))) : 4;
    const h = this._hist;
    if (!h) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="empty">Caricamento…</text>`; return; }
    const all = series.flatMap(([k]) => (h.d[k] || []).map(p => p[1]));
    if (!all.length) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="empty">${h.err ? 'Storico non disponibile' : 'Nessun dato nel periodo'}</text>`; this._sc = Object.assign(this._sc || {}, { [id]: null }); return; }
    let lo = Math.min(...all), hi = Math.max(...all);
    const pad = (hi - lo) * .08 || 1; lo = unit === 'W' ? 0 : Math.floor(lo - pad); hi = Math.ceil(hi + pad);
    const raw = (hi - lo) / NY, e10 = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 2.5, 5, 10].map(k => k * e10).reduce((b, k) => Math.abs(Math.log(k / raw)) < Math.abs(Math.log(b / raw)) ? k : b);
    lo = Math.floor(lo / st) * st; hi = lo + st * Math.ceil((hi - lo) / st - 1e-9); const NT = Math.round((hi - lo) / st);
    const x = t => L + (t - h.t0) / (h.t1 - h.t0) * (W - L - R), y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let g = '';
    for (let i = 0; i <= NT; i++) { const v = lo + (hi - lo) * i / NT, yy = y(v);
      g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" style="stroke:var(--g2)" stroke-width=".8"/><text x="${L - 5}" y="${yy + 3}" text-anchor="end">${unit === 'W' && v >= 1000 ? num(v / 1000, 1) + 'k' : Math.round(v)}</text>`; }
    const long = h.t1 - h.t0 > 30 * 3600e3;
    for (let i = 0; i <= NX; i++) { const t = h.t0 + (h.t1 - h.t0) * i / NX, d = new Date(t);
      const lab = long ? d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' }) + ' ' + two(d.getHours()) + 'h' : two(d.getHours()) + ':' + two(d.getMinutes());
      g += `<text x="${x(t)}" y="${H - 3}" text-anchor="${i === 0 ? 'start' : i === NX ? 'end' : 'middle'}">${lab}</text>`; }
    const summer = this._summer(), cols = [], modes = h.d.mode || [];
    const ACT = ['heating', 'heating_htr', 'dhw', 'cooling'];
    // mode actually producing at t: off/starting take the next active mode (the one being started), else the last one
    const modeAt = t => {
      let i = -1; for (let j = 0; j < modes.length; j++) { if (modes[j][0] <= t) i = j; else break; }
      if (i >= 0 && ACT.includes(modes[i][1])) return modes[i][1];
      for (let j = i + 1; j < modes.length; j++) if (ACT.includes(modes[j][1])) return modes[j][1];
      for (let j = i; j >= 0; j--) if (ACT.includes(modes[j][1])) return modes[j][1];
      return null;
    };
    this._modeAt = modeAt;
    for (let [k, , col] of series) {
      cols.push(col);
      const pts = (h.d[k] || []).slice(); if (!pts.length) continue;
      pts.push([h.t1, pts[pts.length - 1][1]]);
      let d = '', step = unit === 'W';
      pts.forEach((p, i) => { const px = Math.max(L, x(p[0])), py = y(p[1]);
        if (!i) d = `M${px} ${py}`; else d += step ? `H${px}V${py}` : `L${px} ${py}`; });
      if (k === 'pout') {
        // split at every point and every mode change, colour each piece by the mode in force
        const cuts = [...new Set([...pts.map(p => p[0]), ...modes.map(p => p[0]).filter(t => t > pts[0][0] && t < h.t1)])].sort((a, b) => a - b);
        let vi = 0, prev = null;
        for (let c = 0; c < cuts.length - 1; c++) {
          const ta = cuts[c], tb = cuts[c + 1];
          while (vi + 1 < pts.length && pts[vi + 1][0] <= ta) vi++;
          const v = pts[vi][1], xa = Math.max(L, x(ta)), xb = Math.max(L, x(tb)), yy = y(v);
          const cc = v > 0 ? (modeAt(ta) === 'cooling' ? C.blue : C.red) : '#48484a';
          if (prev && prev.yy !== yy) g += `<path d="M${xa} ${prev.yy}V${yy}" stroke="${prev.v > v ? prev.cc : cc}" stroke-width="1.6"/>`;
          if (xb > xa) {
            if (v > 0) g += `<rect x="${xa}" y="${yy}" width="${xb - xa}" height="${y(0) - yy}" fill="${cc}" opacity=".14"/>`;
            g += `<path d="M${xa} ${yy}H${xb}" stroke="${cc}" stroke-width="1.6"/>`;
          }
          prev = { yy, v, cc };
        }
        continue;
      }
      if (unit === 'W') g += `<path d="${d}V${y(0)}H${Math.max(L, x(pts[0][0]))}Z" fill="${col}" opacity=".14"/>`;
      g += `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.6" stroke-linejoin="round"/>`;
    }
    g += `<g id="${id}_cur" style="display:none"><line y1="${T}" y2="${H - B}" style="stroke:var(--tx)" stroke-width=".8" opacity=".5"/>${series.map((s, i) => `<circle r="3.4" fill="${cols[i]}" style="stroke:var(--g1)" stroke-width="1.5"/>`).join('')}</g>`;
    svg.innerHTML = g;
    this._sc = Object.assign(this._sc || {}, { [id]: { x, y, L, W, R, series, cols, unit } });
  }
  _charts() { if (!this._r) return; this._chart('c_pw', SERIES.pw, 'W'); this._chart('c_tp', SERIES.tp, '°C'); }

  _cursor(vx, src) {
    const h = this._hist;
    for (const id of ['c_pw', 'c_tp']) {
      if (this._big && id !== this._big && vx != null) continue;
      const sc = this._sc && this._sc[id], tip = this._r.getElementById(id.replace('c_', 't_')), g = this._r.getElementById(id + '_cur');
      if (!sc || !h || vx == null || vx < sc.L || vx > sc.W - sc.R) { tip.classList.remove('on'); if (g) g.style.display = 'none'; continue; }
      const t = h.t0 + (vx - sc.L) / (sc.W - sc.L - sc.R) * (h.t1 - h.t0);
      const at = arr => { if (!arr || !arr.length || arr[0][0] > t) return null; let a = 0, b = arr.length - 1;
        while (a < b) { const m = (a + b + 1) >> 1; if (arr[m][0] <= t) a = m; else b = m - 1; } return arr[a][1]; };
      g.style.display = ''; g.querySelector('line').setAttribute('x1', vx); g.querySelector('line').setAttribute('x2', vx);
      const dots = g.querySelectorAll('circle'), summer = this._summer();
      let rows = '';
      sc.series.forEach(([k, n, , u], i) => {
        const v = at(h.d[k]); const dot = dots[i];
        if (v == null) { dot.style.display = 'none'; return; }
        dot.style.display = ''; dot.setAttribute('cx', vx); dot.setAttribute('cy', sc.y(v));
        const cool = k === 'pout' && this._modeAt && this._modeAt(t) === 'cooling';
        const name = k === 'pout' ? (cool ? 'Freddo reso' : 'Calore reso') : n;
        if (k === 'pout') dot.setAttribute('fill', cool ? C.blue : C.red);
        rows += `<div><i style="background:${k === 'pout' ? (cool ? C.blue : C.red) : sc.cols[i]}"></i>${name}<em>${u === 'W' ? pw(v) : num(v, 1) + '°'}</em></div>`;
      });
      const d = new Date(t);
      tip.innerHTML = `<b>${d.toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b>${rows}`;
      const svg = this._r.getElementById(id), cw = svg.parentElement.clientWidth, sx = svg.getBoundingClientRect().width / sc.W, left = svg.offsetLeft + vx * sx;
      tip.style.left = (left > cw * .55 ? left - tip.offsetWidth - 12 : left + 12) + 'px';
      tip.classList.add('on');
    }
  }

  set hass(h) {
    this._hass = h;
    if (!this._c) return;
    const first = !this._built;
    if (first) { this._build(); this._req = 0; }
    const dark = this._c.theme === 'dark' || (this._c.theme !== 'light' && (h.themes ? h.themes.darkMode !== false : true));
    this._light = !dark; this._r.querySelector('ha-card').classList.toggle('light', !dark);
    const sig = (dark ? 'd' : 'l') + (this._demo || '') + Object.keys(K).map(k => { const e = this._s(k); return e ? e.state : ''; }).join('|') + (this._c.htr_entity && h.states[this._c.htr_entity] ? h.states[this._c.htr_entity].state : '');
    if (!first && sig === this._sig && !this._force) { this._load(false); return; }
    this._sig = sig; this._force = false;
    const $ = id => this._r.getElementById(id);
    const T = (id, t) => { const e = $(id); if (e && e.textContent !== t) e.textContent = t; };
    const on = (id, b) => { const e = $(id); if (e) e.classList.toggle('on', !!b); };

    const mode = this._s('mode') ? this._s('mode').state : 'off';
    const summer = this._summer();
    const winter = (this._s('season') || {}).state === 'winter';
    const alarm = (this._s('alarm') || {}).state === 'alarm';
    const rpm = this._n('rpm') || 0, running = rpm > 0;
    const cooling = mode === 'cooling', heat = mode === 'heating' || mode === 'heating_htr', dhw = mode === 'dhw';
    const he = this._demo ? { state: DEMO[this._demo].htr ? 'on' : 'off' } : this._c.htr_entity && h.states[this._c.htr_entity];
    const htr = running && (mode === 'heating_htr' || (he && he.state === 'on'));
    const cProd = tcol(this._n('prod')), cRet = tcol(this._n('pret')), cGround = tcol(((this._n('gret') ?? 0) + (this._n('gsup') ?? 0)) / 2);

    T('v_name', this._c.subtitle.replace(/^Ecoforest\s+/i, ''));
    T('tout', this._f('tout', 1, '°'));
    T('season', summer ? 'Estate' : winter ? 'Inverno' : 'Mezza stagione');
    const act = { heat, dhw, cool: cooling, off: mode === 'off' || mode === 'starting' };
    this._r.querySelectorAll('#seg div').forEach(d => d.classList.toggle('on', !!act[d.dataset.m]));
    T('offl', mode === 'starting' ? 'In avvio' : 'Ferma');
    on('alarm', alarm); on('htr', htr); on('f_htr', htr);
    $('t_htr').style.fill = htr ? tcol(this._n('dhw')) : '#8e8e93';

    // sonde
    T('v_gret', this._f('gret', 1, '°')); T('v_gsup', this._f('gsup', 1, '°'));
    const a = this._n('gret'), b = this._n('gsup');
    const dts = a != null && b != null ? 'Δt ' + num(Math.abs(a - b), 1) + ' K' : '';
    T('v_gmeta', this._mob ? dts : (dts ? dts + '   ·   ' : '') + this._f('gpress', 1, ' bar'));
    T('v_gpr', this._f('gpress', 1, ' bar'));
    const gpv = this._n('gpump') || 0;
    T('v_gpump', num(gpv, 0) + ' %');
    this._r.querySelectorAll('#gflows path').forEach(p => { p.classList.toggle('on', gpv > 0); p.setAttribute('stroke', cGround); });
    $('gp').querySelector('.pumptri').setAttribute('fill', gpv > 0 ? cGround : '#636366');

    // PDC
    const eff = summer ? this._n('eer') : this._n('cop');
    T('v_copl', summer ? 'EER' : 'COP');
    T('v_cop', running && eff ? num(eff, 1) : '–');
    const load = Math.min(rpm / (+this._c.max_rpm || 9000), 1);
    $('arc').setAttribute('stroke-dasharray', `${running ? Math.max(load, .02) * 75 : 0} 100`);
    $('arc').style.opacity = running ? 1 : 0;
    $('arc').setAttribute('stroke', loadcol(load));
    const rot = $('rot'); rot.classList.toggle('on', running);
    rot.style.setProperty('--spd', running ? Math.max(6, 36000 / rpm) + 's' : '0s');
    T('v_cmp', running ? num(load * 100, 0) + ' %' : 'Fermo');
    T('v_rpmn', running ? num(rpm, 0) + ' giri/min' : '');
    T('v_pv', this._f('prod', 1, '°')); T('v_rv', this._f('pret', 1, '°'));
    T('v_rpm', running ? 'Compressore ' + num(load * 100, 0) + ' %  ·  ' + num(rpm, 0) + ' giri/min' : 'Compressore fermo');
    T('v_pin', pw(this._n('pin'))); T('v_pout', pw(this._n('pout')));
    T('v_prod', 'Produzione ' + this._f('prod', 1, '°') + '   ·   Ritorno ' + this._f('pret', 1, '°'));

    // produzione
    const ppv = this._n('ppump') || 0;
    T('v_ppump', num(ppv, 0) + ' %');
    $('pp').querySelector('.pumptri').setAttribute('fill', ppv > 0 ? cProd : '#636366');
    // l'acqua gira quando gira la pompa, anche a compressore fermo (30 % verso l'accumulo tra un ciclo e l'altro)
    const flowing = ppv > 0 || (running && (heat || cooling || dhw)), toDhw = flowing && dhw, toBuf = flowing && !dhw;
    ['f_main', 'f_buf', 'f_dhw'].forEach(i => $(i).setAttribute('stroke', cProd)); ['f_bufr', 'f_dhwr', 'f_ret'].forEach(i => $(i).setAttribute('stroke', cRet));
    $('f_htr').setAttribute('stroke', tcol(Math.max(this._n('dhw') ?? 0, this._n('prod') ?? 0)));
    on('f_main', toBuf || toDhw); on('f_buf', toBuf); on('f_bufr', toBuf); on('f_dhw', toDhw); on('f_dhwr', toDhw || htr); on('f_ret', toBuf || toDhw || htr);
    $('v3up').setAttribute('fill', toBuf ? cProd : '#636366'); $('v3dn').setAttribute('fill', toDhw ? cProd : '#636366');

    // accumulo
    const bk = summer ? 'bufc' : 'bufh', bsk = summer ? 'bufspc' : 'bufsph';
    $('g_buf').dataset.k = bk;
    const tk = c => this._light ? '#1c1c1e' : '#fff';
    T('v_buf', this._f(bk, 1, '°')); $('v_buf').style.fill = tk(tcol(this._n(bk)));  T('v_bufsp', 'Setpoint ' + this._f(bsk, 1, '°'));
    $('bl').setAttribute('fill', tcol(this._n(bk)));
    // ACS
    T('v_dhw', this._f('dhw', 1, '°')); $('v_dhw').style.fill = tk(tcol(this._n('dhw')));  T('v_dhwsp', 'Setpoint ' + this._f('dhwsp', 1, '°'));
    $('dl').setAttribute('fill', tcol(this._n('dhw')));
    // SG2
    const valve = this._n('valve') || 0;
    T('v_sg2', this._f('sg2', 1, '°'));
    T('v_sg2sp', 'Setpoint ' + this._f(summer ? 'sg2spc' : 'sg2sph', 1, '°'));
    T('v_valve', 'Miscelatrice ' + this._f('valve', 0, ' %'));
    $('f_sg2').setAttribute('stroke', tcol(this._n('sg2'))); on('f_sg2', true);
    $('f_sg2r').setAttribute('stroke', tcol(this._n('sg2'))); on('f_sg2r', true);
    $('floor').style.stroke = tcol(this._n('sg2'));

    // riepiloghi
    const kwh = k => { const v = this._n(k); return v == null ? '–' : `${num(v, 0)}<span>kWh</span>`; };
    const mwh = k => { const v = this._n(k); return v == null ? '–' : (v >= 1000 ? `${num(v / 1000, 2)}<span>MWh</span>` : `${num(v, 0)}<span>kWh</span>`); };
    $('k1').textContent = this._f('spfm', 1); $('k2').innerHTML = kwh('coolm'); $('k3').innerHTML = kwh('heatm'); $('k4').innerHTML = kwh('elm');
    $('s1').textContent = this._f('spfy', 1); $('s2').innerHTML = mwh('ely'); $('s3').innerHTML = mwh('heaty'); $('s4').innerHTML = mwh('cooly');

    const sk = summer ? 's' : 'w', seasonChanged = this._season !== undefined && this._season !== sk;
    this._season = sk;
    if (first || seasonChanged) {
      const lg = (id, s) => { $(id).innerHTML = s.map(([k, n, c]) => `<span data-k="${k === 'buf' ? bk : k}"><i style="background:${k === 'pout' && summer ? C.blue : c}"></i>${k === 'pout' ? (summer ? 'Freddo reso' : 'Calore reso') : n}</span>`).join(''); };
      $('lg_pw').innerHTML = SERIES.pwlg.map(([k, n, c]) => `<span data-k="${k}"><i style="background:${c}"></i>${n}</span>`).join(''); lg('lg_tp', SERIES.tp); this._rangeUi(); this._charts();
    }
    this._load(seasonChanged);
  }
}
if (!customElements.get('ecoforest-pdc-card')) customElements.define('ecoforest-pdc-card', EcoforestPdcCard);
window.customCards = window.customCards || [];
if (!window.customCards.some(c => c.type === 'ecoforest-pdc-card'))
  window.customCards.push({ type: 'ecoforest-pdc-card', name: 'Ecoforest – pompa di calore', description: 'Schema animato e grafici della pompa di calore Ecoforest ecoGEO' });
console.info('%c ECOFOREST-PDC-CARD %c ' + VERSION, 'background:#30d158;color:#000', 'color:#30d158');

/* ---------- Ecoforest – elenco dettagli (stile Impostazioni di iPhone) ----------
   type: custom:ecoforest-pdc-list
   title / subtitle / theme: auto|dark|light / columns (default 3)
   sections:
     - title: Adesso
       rows:
         - entity: sensor....        name: ...   icon: mdi:...
           tint: temp | load | <colore>     spark: true     (mini grafico 24 ore)
           when: { entity: sensor..., state: summer }  oppure  { ..., state_not: summer }
         - name: Δt sonde   diff: [sensor.a, sensor.b]   unit: K   icon: mdi:delta     */
const LCSS = `
:host{display:block;max-width:1180px;margin:0 auto;--f:-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","Inter","Helvetica Neue",Roboto,sans-serif}
ha-card{--bg:#000;--tx:#f5f5f7;--g1:#1c1c1e;--g2:#2c2c2e;--sep:rgba(84,84,88,.6);--mut:#8e8e93;--hov:#2c2c2e}
ha-card.light{--bg:#f2f2f7;--tx:#1c1c1e;--g1:#fff;--g2:#e5e5ea;--sep:rgba(60,60,67,.18);--mut:#6e6e73;--hov:#e5e5ea}
ha-card{display:block;background:var(--bg);color:var(--tx);border:none;border-radius:28px;font-family:var(--f);padding:22px;-webkit-font-smoothing:antialiased;letter-spacing:-.1px}
.hd{margin:0 4px 18px}
.hd h2{margin:0;font-size:28px;font-weight:700;letter-spacing:-.5px}
.hd p{margin:2px 0 0;color:var(--mut);font-size:14px}
.cols{column-count:var(--cols,3);column-gap:16px}
.sec{break-inside:avoid;margin-bottom:22px}
.sec h3{margin:0 16px 7px;font-size:13px;font-weight:500;color:var(--mut);text-transform:uppercase;letter-spacing:.2px}
.grp{background:var(--g1);border-radius:14px;overflow:hidden}
.row{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 14px;cursor:pointer;position:relative;transition:background .15s}
.row:hover{background:var(--hov)}
.row:not(.first)::before{content:"";position:absolute;top:0;left:56px;right:0;border-top:.5px solid var(--sep)}
.ic{flex:none;width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:#fff;--mdc-icon-size:18px}
.nm{flex:1;min-width:0;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sp{flex:none;width:64px;height:22px}
.sp path{fill:none;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round}
.vl{flex:none;font-size:15px;color:var(--mut);font-variant-numeric:tabular-nums;text-align:right;max-width:45%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ch{color:var(--mut);opacity:.5;font-size:17px;margin-left:-4px}
@media (max-width:1000px){.cols{column-count:min(var(--cols,3),2)}}
@media (max-width:640px){.cols{column-count:1}ha-card{padding:18px 12px}.hd h2{font-size:26px}.sp{width:44px}.row{gap:10px;padding:0 12px}.row:not(.first)::before{left:52px}}
`;
const TINT = { power: C.yellow, heat: C.red, cool: C.blue, pump: '#7fa3d9', pressure: '#8e8e93', ground: C.ground, info: '#8e8e93', alarm: '#d6837c', mode: C.purple, energy: C.green, valve: '#86c4cf', clock: '#a3a3a8' };
const lum = c => { let m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(c), r, g, b; if (m) [r, g, b] = m.slice(1).map(Number); else if (/^#[0-9a-f]{6}$/i.test(c)) [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); else return 0; return .299 * r + .587 * g + .114 * b; };
class EcoforestPdcList extends HTMLElement {
  setConfig(c) { this._c = Object.assign({ title: 'Dettagli', subtitle: 'Ecoforest ecoGEO 1-9 HTR', columns: 3, sections: [] }, c); this._built = false; if (this._hass) this.hass = this._hass; }
  getCardSize() { return 12; }
  connectedCallback() { this._tm = setInterval(() => this._spark(true), 300e3); }
  disconnectedCallback() { clearInterval(this._tm); }
  _rows() { return this._c.sections.flatMap(s => s.rows || []); }
  _build() {
    const r = this.shadowRoot || this.attachShadow({ mode: 'open' });
    let html = `<style>${LCSS}</style><ha-card style="--cols:${this._c.columns}"><div class="hd"><h2>${esc(this._c.title)}</h2>${this._c.subtitle ? `<p>${esc(this._c.subtitle)}</p>` : ''}</div><div class="cols">`;
    this._c.sections.forEach((s, i) => {
      html += `<div class="sec" data-s="${i}"><h3>${esc(s.title || '')}</h3><div class="grp">`;
      (s.rows || []).forEach((w, j) => {
        html += `<div class="row" data-r="${i}.${j}"><div class="ic"><ha-icon icon="${esc(w.icon || 'mdi:circle-small')}"></ha-icon></div><div class="nm">${esc(w.name || '')}</div>${w.spark ? '<svg class="sp" viewBox="0 0 64 22" preserveAspectRatio="none"><path/></svg>' : ''}<div class="vl">–</div><div class="ch">›</div></div>`;
      });
      html += `</div></div>`;
    });
    r.innerHTML = html + `</div></ha-card>`;
    r.querySelectorAll('.row').forEach(el => el.onclick = () => {
      const [i, j] = el.dataset.r.split('.').map(Number), w = this._c.sections[i].rows[j], id = w.entity || (w.diff && w.diff[0]);
      if (id) this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: id } }));
    });
    this._r = r; this._built = true; this._sig = null;
  }
  _num(id) { const e = this._hass.states[id]; const v = e ? parseFloat(e.state) : NaN; return isNaN(v) ? null : v; }
  _fmt(w) {
    const h = this._hass;
    if (w.diff) { const a = this._num(w.diff[0]), b = this._num(w.diff[1]); return a == null || b == null ? '–' : num(Math.abs(b - a), 1) + ' ' + (w.unit || ''); }
    const e = h.states[w.entity]; if (!e) return '–';
    if (['unavailable', 'unknown'].includes(e.state)) return '–';
    try { if (h.formatEntityState) return h.formatEntityState(e); } catch (_) { }
    const u = e.attributes.unit_of_measurement; return e.state + (u ? ' ' + u : '');
  }
  _tint(w) {
    const t = w.tint || 'info';
    if (t === 'temp') { const v = w.entity ? this._num(w.entity) : null; return tcol(v); }
    if (t === 'load') { const v = this._num(w.entity); return loadcol(v == null ? 0 : Math.min(1, v / (this._c.max_rpm || 9000))); }
    return TINT[t] || t;
  }
  _show(w) {
    if (!w.when) return true; const e = this._hass.states[w.when.entity]; const s = e ? e.state : '';
    if (w.when.state != null) return [].concat(w.when.state).includes(s);
    if (w.when.state_not != null) return ![].concat(w.when.state_not).includes(s);
    return true;
  }
  set hass(h) {
    this._hass = h; if (!this._c) return;
    if (!this._built) this._build();
    const dark = this._c.theme === 'dark' || (this._c.theme !== 'light' && (h.themes ? h.themes.darkMode !== false : true));
    this._r.querySelector('ha-card').classList.toggle('light', !dark);
    const ids = new Set(); this._rows().forEach(w => { if (w.entity) ids.add(w.entity); if (w.diff) w.diff.forEach(x => ids.add(x)); if (w.when) ids.add(w.when.entity); });
    const sig = (dark ? 'd' : 'l') + [...ids].map(i => h.states[i] ? h.states[i].state : '').join('|');
    if (sig !== this._sig) {
      this._sig = sig;
      this._c.sections.forEach((s, i) => {
        let any = false;
        (s.rows || []).forEach((w, j) => {
          const el = this._r.querySelector(`[data-r="${i}.${j}"]`), sh = this._show(w); el.style.display = sh ? '' : 'none'; if (!sh) return; any = true;
          el.querySelector('.vl').textContent = this._fmt(w);
          const tn = this._tint(w), ic = el.querySelector('.ic'); ic.style.background = tn; ic.style.color = lum(tn) > 175 ? 'rgba(0,0,0,.62)' : '#fff';
        });
        this._r.querySelector(`[data-s="${i}"]`).style.display = any ? '' : 'none';
      });
      this._fixSep();
    }
    this._spark(false);
  }
  _fixSep() { // the separator must skip hidden rows
    this._r.querySelectorAll('.grp').forEach(g => { let first = true; g.querySelectorAll('.row').forEach(el => { if (el.style.display === 'none') return; el.classList.toggle('first', first); first = false; }); });
  }
  async _spark(force) {
    const rows = this._rows().filter(w => w.spark && w.entity); if (!rows.length || !this._hass) return;
    if (!force && this._sp && Date.now() - this._sp < 300e3) return; this._sp = Date.now();
    const end = new Date(), start = new Date(end - 24 * 3600e3);
    let res;
    try { res = await this._hass.callWS({ type: 'history/history_during_period', start_time: start.toISOString(), end_time: end.toISOString(), entity_ids: [...new Set(rows.map(w => w.entity))], minimal_response: true, no_attributes: true, significant_changes_only: false }); } catch (_) { return; }
    this._c.sections.forEach((s, i) => (s.rows || []).forEach((w, j) => {
      if (!w.spark || !w.entity) return;
      const pts = (res[w.entity] || []).map(p => [((p.lu || p.last_updated) * (p.lu ? 1000 : 1)) || Date.parse(p.last_updated), parseFloat(p.s != null ? p.s : p.state)]).filter(p => !isNaN(p[1]));
      const path = this._r.querySelector(`[data-r="${i}.${j}"] .sp path`); if (!path) return;
      if (pts.length < 2) { path.setAttribute('d', ''); return; }
      const t0 = +start, t1 = +end, vs = pts.map(p => p[1]); let lo = Math.min(...vs), hi = Math.max(...vs); if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
      const X = t => Math.max(0, Math.min(64, (t - t0) / (t1 - t0) * 64)), Y = v => 20 - (v - lo) / (hi - lo) * 18;
      let d = '', py = null; pts.forEach(([t, v], k) => { const x = X(t), y = Y(v); d += k ? `H${x.toFixed(1)}V${y.toFixed(1)}` : `M${x.toFixed(1)} ${y.toFixed(1)}`; py = y; });
      d += `H64`;
      path.setAttribute('d', d); path.style.stroke = this._tint(w);
    }));
  }
}
if (!customElements.get('ecoforest-pdc-list')) customElements.define('ecoforest-pdc-list', EcoforestPdcList);
if (!window.customCards.some(c => c.type === 'ecoforest-pdc-list'))
  window.customCards.push({ type: 'ecoforest-pdc-list', name: 'Ecoforest – elenco dettagli', description: 'Valori della pompa di calore in elenchi raggruppati, stile iPhone' });
})();
