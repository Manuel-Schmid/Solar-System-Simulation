// h('button.tool', { onclick }, 'text', child) builds an element
export function h(tag, props = {}, ...children) {
    const [name, ...classes] = tag.split('.');
    const el = document.createElement(name || 'div');
    if (classes.length) el.className = classes.join(' ');
    for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null || v === false) continue;
        if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
        else if (k in el && !k.startsWith('aria') && k !== 'list') el[k] = v;
        else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
    return el;
}

const P = {
    land: '<path d="M12 4v10M8 10.500l4 4 4-4M3 19.500c3-2 5-2 9-2s6 0 9 2"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    flask: '<path d="M9.5 3.5h5M10.5 3.5v6L5 18.5a1.5 1.5 0 001.3 2h11.4a1.5 1.5 0 001.3-2l-5.500-9v-6M7.500 15h9"/>',
    ship: '<path d="M12 2.500c3 2.500 4 6 4 9.500l3.500 4v3l-5-1.500h-5L4.500 19v-3l3.500-4c0-3.500 1-7 4-9.500z"/><path d="M10.500 20.500h3"/>',
    sizes: '<circle cx="5" cy="16" r="2"/><circle cx="17" cy="12" r="5"/><circle cx="9.500" cy="15" r="1.200"/>',
    camera: '<path d="M4 7.500h3.500L9 5h6l1.500 2.500H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 114 2c-1 .7-1.500 1.200-1.500 2.300M12 17v.01"/>',
    play: '<path d="M7.500 5v14l11-7z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
    slower: '<path d="M12 6l-6 6 6 6M18.500 6l-6 6 6 6"/>', faster: '<path d="M12 6l6 6-6 6M5.500 6l6 6-6 6"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M14.500 5.500L8 12l6.500 6.500"/>', next: '<path d="M9.500 5.500L16 12l-6.500 6.500"/>',
    undo: '<path d="M8.500 5L4.500 9l4 4M5 9h9a5 5 0 010 10h-3"/>', reset: '<path d="M5 12a7 7 0 107-7c-2.500 0-4.500 1.200-5.800 3M6 4v4.300h4.300"/>',
    share: '<path d="M12 15V4M8 7.500L12 4l4 3.500M5 13v6.500h14V13"/>', lock: '<circle cx="12" cy="12" r="3.500"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3"/>',
    sound: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a7.500 7.500 0 010 11"/>', star: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.500 2.500M15.500 15.500L18 18M18 6l-2.500 2.500M8.500 15.500L6 18"/><circle cx="12" cy="12" r="2.500"/>',
    hole: '<circle cx="12" cy="12" r="4" fill="currentColor"/><ellipse cx="12" cy="12" rx="10" ry="3.200"/>', trash: '<path d="M5 7h14M9.500 7V4.500h5V7M7 7l1 13h8l1-13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', home: '<circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="5.500"/><circle cx="12" cy="12" r="9.500"/>', calendar: '<path d="M4.500 6h15v14h-15zM4.500 10.500h15M8.500 3.500V7M15.500 3.500V7"/>',
    trophy: '<path d="M7.500 4h9v6a4.500 4.500 0 01-9 0zM7.500 5.500H4c0 3.500 1.500 5 3.500 5M16.500 5.500H20c0 3.500-1.500 5-3.500 5M12 14.500V18M8.500 20.500h7L15 18H9z"/>', download: '<path d="M12 4v11M8 11.500l4 3.500 4-3.500M5 19.500h14"/>',
};

export function icon(name) {
    const s = document.createElement('span');
    s.className = 'icon';
    s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] ?? ''}</svg>`;
    return s;
}

export const iconButton = (name, label, onclick, extra = {}) => h('button.icon-button', { type: 'button', title: label, 'aria-label': label, onclick, ...extra }, icon(name));

export function toggleRow(label, value, onchange, hint) {
    const input = h('input', { type: 'checkbox', checked: value, role: 'switch', onchange: e => onchange(e.target.checked) });
    const row = h('label.row.switch', {}, h('span.row-text', {}, label, hint && h('small', {}, hint)), input, h('span.knob'));
    row.set = v => { input.checked = v; };
    return row;
}

export function sliderRow(label, { min, max, step = 1, value, format = v => v, oninput, onstart, onend }) {
    const out = h('output', {}, String(format(value)));
    const paint = v => { out.textContent = format(v); input.style.setProperty('--fill', `${(v - min) / (max - min) * 100}%`); };
    const input = h('input', { type: 'range', min, max, step, 'aria-label': label, oninput: () => { paint(+input.value); oninput(+input.value); }, onpointerdown: () => onstart?.(), onchange: () => onend?.() });
    input.value = value;
    paint(value);
    const row = h('div.row.slider', {}, h('span.row-text', {}, label), out, input);
    row.set = v => { input.value = v; paint(v); };
    row.input = input;
    return row;
}

export function choiceRow(label, options, value, onchange) {
    const buttons = options.map(([v, text]) => h('button', { type: 'button', onclick: () => { row.set(v); onchange(v); } }, text));
    const row = h('div.row.choice', {}, h('span.row-text', {}, label), h('div.segmented', { role: 'group', 'aria-label': label }, buttons));
    row.set = v => buttons.forEach((b, i) => { const on = options[i][0] === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    row.set(value);
    return row;
}
