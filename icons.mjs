const paths = {
  book: '<path d="M3 4.5C6.8 3.6 9.8 4.3 12 6v14c-2.4-1.8-5.5-2.5-9-1.5zM21 4.5c-3.8-.9-6.8-.2-9 1.5v14c2.4-1.8 5.5-2.5 9-1.5z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  guide: '<circle cx="12" cy="12" r="9"/><path d="m16 8-3 5-5 3 3-5z"/>',
  bookmark: '<path d="M6 3.5h12v17l-6-4-6 4z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
  filter:
    '<path d="M3 6h8m5 0h5M3 12h2m5 0h11M3 18h11m5 0h2"/><circle cx="13.5" cy="6" r="2.2"/><circle cx="7.5" cy="12" r="2.2"/><circle cx="16.5" cy="18" r="2.2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6-6-6 6 6 6"/>',
  swap: '<path d="M3 8h16l-4-4m6 12H5l4 4"/>',
  first: '<path d="M5 5v14m12-13-7 6 7 6"/>',
  prev: '<path d="m15 5-7 7 7 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  last: '<path d="M19 5v14M7 6l7 6-7 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
};
export function icon(id) {
  const ns = 'http://www.w3.org/2000/svg',
    n = document.createElementNS(ns, 'svg');
  n.setAttribute('viewBox', '0 0 24 24');
  n.setAttribute('aria-hidden', 'true');
  n.classList.add('lib-icon');
  n.innerHTML = paths[id] ?? '';
  return n;
}
export function piece(id) {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg'),
    use = document.createElementNS(ns, 'use');
  svg.setAttribute('viewBox', '0 0 45 45');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'lib-piece');
  use.setAttribute('href', '/library/pieces.svg#' + id);
  svg.append(use);
  return svg;
}
