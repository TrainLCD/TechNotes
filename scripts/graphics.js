const icons = {
  search: '<circle cx="10.8" cy="10.8" r="7.5"/><path d="m16.5 16.5 4.8 4.8"/>',
  moon: '<path d="M20.9 14A9.3 9.3 0 0 1 10 3.1 9.2 9.2 0 1 0 20.9 14Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.5 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.8M3 12h.8M3 18h.8"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  tag: '<path d="M3 4a1 1 0 0 1 1-1h7l10 10a1 1 0 0 1 0 1l-7 7a1 1 0 0 1-1 0L3 11Z"/><circle cx="8" cy="8" r="1"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  menu: '<path d="M3 5h18M3 12h18M3 19h18"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a1 1 0 0 1 1 1v1"/>',
}
export function icon(name, size = 20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round" class="icon-${name}">${icons[name]}</svg>`
}

// Each illustration shares the construction lines and paper grid of the logo.
const drawings = {
  cloud: `<path d="M64 73a20 20 0 0 1-2-40 28 28 0 0 1 53 4 18 18 0 1 1 2 36z"/>
    <path d="M90 57V31m-11 11 11-11 11 11M90 73v13m-24 0h48"/>
    <g fill="var(--paper)"><circle cx="62" cy="86" r="4"/><circle cx="90" cy="86" r="4"/><circle cx="118" cy="86" r="4"/></g>`,
  atom: `<circle cx="90" cy="56" r="7" fill="currentColor"/>${[0, 60, 120].map((r) => `<ellipse transform="rotate(${r} 90 56)" cx="90" cy="56" rx="43" ry="16"/>`).join('')}`,
  map: `<path d="m45 52 29-10 29 10 25-9 10 37-32 10-32-9-35 9zM74 42v39m29-29 3 38"/>
    <path d="m45 61 29 8 15-4 17 10 15-13 12 4M56 48 50 87m67-40 3 15m-38 21 7-18" stroke-width="1.1"/>
    <path d="M111 40q0 12-21 32Q69 52 69 40a21 21 0 1 1 42 0z" fill="var(--paper)"/>
    <circle cx="90" cy="40" r="8"/> `,
  route: `<path d="M23 83h37l54-54h42M24 33h44l46 46h42M92 12v88" stroke-width="4"/>
    <g fill="var(--paper)">${[
      [41, 83],
      [41, 33],
      [68, 33],
      [92, 51],
      [92, 61],
      [137, 29],
      [136, 79],
      [72, 71],
      [92, 91],
      [92, 22],
      [113, 78],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4"/>`)
      .join('')}</g>`,
  trace: `<path d="M35 82q-5-25 20-25h65a15 15 0 0 0 0-30H97M125 86H91a11 11 0 0 1 0-22" stroke-dasharray="5 5"/>
    <circle cx="35" cy="83" r="5"/><circle cx="125" cy="86" r="5"/>
    <path d="M89 34q0 12-18 30Q53 46 53 34a18 18 0 0 1 36 0z" fill="var(--paper)"/><circle cx="71" cy="34" r="6"/> `,
  screen: `<rect x="37" y="22" width="106" height="68" rx="6"/><path d="M37 40h106M56 32h16M46 56h53M46 71h53"/><circle cx="60" cy="71" r="4" fill="var(--paper)"/><path d="M130 68a15 15 0 0 1-13-16 14 14 0 1 0 13 16Z"/> `,
  train: `<rect x="58" y="16" width="64" height="74" rx="10"/><rect x="64" y="32" width="52" height="32" rx="4"/><path d="M90 33v30M80 24h20M68 74h6m30 0h6M58 81h64m-55 9-7 8m53-8 7 8M75 95h30"/>`,
}

export function illustration(type) {
  if (!Object.hasOwn(drawings, type)) throw Error('Unknown illustration: ' + type)
  return `<div class="thumb ${type}" aria-hidden="true">
    <svg viewBox="0 0 180 112" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
      <g opacity=".55" stroke-width=".7">
        <path d="M26 9v94M154 9v94M12 18h156M12 94h156M90 0v112M0 56h180" stroke-dasharray="4 4"/>
        <path d="M21 18h10m-5-5v10m123 71h10m-5-5v10M21 94h10m-5-5v10m123-76v-10m-5 5h10"/>
      </g>${drawings[type]}
    </svg>
  </div>`
}
