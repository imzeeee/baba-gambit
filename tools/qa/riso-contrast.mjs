/**
 * Inspect painted DOM text without changing the page or reading application state.
 * Keep every helper inside this function: QA injects inspectPaperContrast.toString().
 * Counts are text runs; hidden/inert/illustration text is omitted, while visible
 * disabled-control text is counted in `exempted` (WCAG 1.4.3 inactive UI exception).
 * Solid CSS backgrounds and SVG fills are composited, including group opacity.
 * Raster images, CSS background images/pseudo-elements, SVG gradients/filters
 * and hatch strokes are not rasterized; they need screenshot/layout review.
 */
export function inspectPaperContrast(selector = 'body') {
  const result = {audited: 0, exempted: 0, issues: []};
  const SVG = 'http://www.w3.org/2000/svg';
  const styles = new WeakMap(), colors = new Map(), geometry = new WeakMap();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', {willReadFrequently: true, colorSpace: 'srgb'});
  if (!context) throw new Error('Contrast audit needs a 2D canvas color parser');
  const clear = [0, 0, 0, 0], white = [255, 255, 255, 1];
  const styleOf = node => {
    if (!styles.has(node)) styles.set(node, getComputedStyle(node));
    return styles.get(node);
  };
  const parse = value => {
    value = String(value ?? '').trim();
    if (!value || value === 'none' || !CSS.supports('color', value)) return null;
    if (!colors.has(value)) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      const rgba = context.getImageData(0, 0, 1, 1).data;
      colors.set(value, [rgba[0], rgba[1], rgba[2], rgba[3] / 255]);
    }
    return colors.get(value);
  };
  const over = (front, back) => {
    const alpha = front[3] + back[3] * (1 - front[3]);
    return alpha ? [0, 1, 2].map(i => (front[i] * front[3] + back[i] * back[3] * (1 - front[3])) / alpha).concat(alpha) : clear;
  };
  const faded = (color, opacity) => [color[0], color[1], color[2], color[3] * opacity];
  const opacityOf = node => Number(styleOf(node).opacity);
  const backgroundOf = node => node.namespaceURI !== SVG || node.localName === 'svg' ? parse(styleOf(node).backgroundColor) ?? clear : clear;
  const luminance = color => color.slice(0, 3).map(channel => {
    channel /= 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  }).reduce((value, channel, i) => value + channel * [.2126, .7152, .0722][i], 0);
  const contrast = (a, b) => {
    const x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
  };
  const hex = color => '#' + color.slice(0, 3).map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('');
  const pathOf = node => {
    const path = [];
    for (let current = node; current; current = current.parentElement) {
      if (current.id) {path.unshift('#' + CSS.escape(current.id)); break;}
      let part = current.localName;
      const classes = [...current.classList].slice(0, 2);
      if (classes.length) part += '.' + classes.map(name => CSS.escape(name)).join('.');
      const peers = current.parentElement ? [...current.parentElement.children].filter(peer => peer.localName === current.localName) : [];
      if (peers.length > 1) part += `:nth-of-type(${peers.indexOf(current) + 1})`;
      path.unshift(part);
      if (current === document.body) break;
    }
    return path.join(' > ');
  };
  const illustrations = '.food-portrait,.story-scene-art,.v33-title-art,.v32-scene-art,.v32-chen-portrait,.manual-comic-art,.presentation-panel-art,.presentation-ending-art,svg[role="presentation"]';
  const omittedTags = new Set(['script', 'style', 'template', 'noscript', 'defs', 'symbol', 'clippath', 'mask', 'pattern', 'lineargradient', 'radialgradient', 'filter', 'title', 'desc']);
  const blocked = node => {
    for (let current = node; current; current = current.parentElement) {
      const style = styleOf(current);
      if (omittedTags.has(current.localName.toLowerCase()) || current.hasAttribute('hidden') || current.hasAttribute('inert') || current.matches(illustrations) || style.display === 'none' || style.contentVisibility === 'hidden' || opacityOf(current) === 0) return true;
      if (current.localName === 'details' && !current.open) {
        const summary = [...current.children].find(child => child.localName === 'summary');
        if (current !== node && !summary?.contains(node)) return true;
      }
    }
    return false;
  };
  const disabled = node => node.matches(':disabled') || !!node.closest('button:disabled,input:disabled,select:disabled,textarea:disabled,option:disabled,optgroup:disabled,[aria-disabled="true"]');
  const clippedRect = (rect, node) => {
    let left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
    let top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
    for (let parent = node; parent && right > left && bottom > top; parent = parent.parentElement) {
      const style = styleOf(parent), boundary = parent.getBoundingClientRect();
      if (/(hidden|clip|auto|scroll)/.test(style.overflowX)) {left = Math.max(left, boundary.left); right = Math.min(right, boundary.right);}
      if (/(hidden|clip|auto|scroll)/.test(style.overflowY)) {top = Math.max(top, boundary.top); bottom = Math.min(bottom, boundary.bottom);}
    }
    return right > left && bottom > top ? {x: (left + right) / 2, y: (top + bottom) / 2} : null;
  };
  const rootSvgOf = node => {
    let svg = node.ownerSVGElement;
    while (svg?.ownerSVGElement) svg = svg.ownerSVGElement;
    return svg;
  };
  const containsPoint = (node, point) => {
    const rect = node.getBoundingClientRect();
    if (point.x < rect.left || point.x > rect.right || point.y < rect.top || point.y > rect.bottom) return false;
    try {
      const matrix = node.getScreenCTM();
      if (!matrix) return false;
      return node.isPointInFill(new DOMPoint(point.x, point.y).matrixTransform(matrix.inverse()));
    } catch {return false;}
  };
  const paintOf = (node, point, depth = 0) => {
    const style = styleOf(node);
    const fill = style.fill === 'currentcolor' ? style.color : style.fill;
    let color = parse(fill);
    // A paint server may specify a solid fallback, or a repeating hatch with a
    // full-tile solid base. Do not confuse either with the page's paper color.
    if (!color && depth < 3 && fill.startsWith('url(')) {
      const id = fill.match(/#([^\s)"']+)/)?.[1];
      const server = id && document.getElementById(decodeURIComponent(id));
      const fallback = fill.slice(fill.lastIndexOf(')') + 1).trim();
      color = parse(fallback);
      if (!color && server?.localName === 'pattern') {
        const base = [...server.children].find(child => child.localName === 'rect' && Number(child.getAttribute('x') ?? 0) <= 0 && Number(child.getAttribute('y') ?? 0) <= 0 && Number(child.getAttribute('width')) >= Number(server.getAttribute('width')) && Number(child.getAttribute('height')) >= Number(server.getAttribute('height')));
        if (base) color = paintOf(base, point, depth + 1);
      }
    }
    return color ? faded(color, Number(style.fillOpacity)) : clear;
  };
  const svgUnderlays = (text, point) => {
    const svg = rootSvgOf(text);
    if (!svg) return () => clear;
    if (!geometry.has(svg)) geometry.set(svg, [...svg.querySelectorAll('rect,path,circle,ellipse,polygon,polyline')].filter(node => !node.closest('defs,symbol,clipPath,mask,pattern')));
    const all = geometry.get(svg);
    // Hit testing comes first; geometry fallback includes pointer-events:none
    // card faces, which elementsFromPoint intentionally does not return.
    const hits = document.elementsFromPoint(point.x, point.y).filter(node => node.namespaceURI === SVG && all.includes(node));
    const candidates = [...new Set([...hits, ...all])];
    const paints = new Map(), relevant = new Set(), rendered = new Map();
    for (const shape of candidates) {
      if (!(shape.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING) || blocked(shape) || styleOf(shape).visibility !== 'visible' || !containsPoint(shape, point)) continue;
      const paint = paintOf(shape, point);
      if (!paint[3]) continue;
      paints.set(shape, paint);
      for (let parent = shape; parent && svg.contains(parent); parent = parent.parentElement) relevant.add(parent);
    }
    const render = node => {
      if (!relevant.has(node)) return clear;
      if (rendered.has(node)) return rendered.get(node);
      let color = paints.get(node) ?? clear;
      for (const child of node.children) color = over(render(child), color);
      color = faded(over(color, backgroundOf(node)), opacityOf(node));
      rendered.set(node, color);
      return color;
    };
    return node => {
      let color = clear;
      for (let previous = node.previousElementSibling; previous; previous = previous.previousElementSibling) color = over(color, render(previous));
      return color;
    };
  };
  const sample = (node, point, rawInk) => {
    const under = node.namespaceURI === SVG ? svgUnderlays(node, point) : () => clear;
    let ink = rawInk, paper = clear;
    for (let current = node; current; current = current.parentElement) {
      const background = backgroundOf(current), opacity = opacityOf(current);
      ink = faded(over(ink, background), opacity);
      paper = faded(over(paper, background), opacity);
      if (current.namespaceURI === SVG && current.parentElement?.namespaceURI === SVG) {
        const siblings = under(current);
        ink = over(ink, siblings);
        paper = over(paper, siblings);
      }
    }
    // The browser's default canvas is white. Actual root/body paper colors are
    // already composited above; a custom property alone does not paint a pixel.
    return {fg: over(ink, white), bg: over(paper, white)};
  };
  const inspect = (node, text, rects, controlStyle) => {
    const style = controlStyle ?? styleOf(node);
    if (style.visibility !== 'visible') return;
    const points = rects.map(rect => clippedRect(rect, node)).filter(Boolean);
    if (!points.length) return;
    if (disabled(node)) {result.exempted++; return;}
    const svgText = node.namespaceURI === SVG;
    const ink = svgText ? paintOf(node, points[0]) : parse(style.color);
    if (!ink?.[3]) return;
    let fontSize = parseFloat(style.fontSize);
    if (svgText) {
      const matrix = node.getScreenCTM?.();
      if (matrix) fontSize *= Math.min(Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d));
    }
    const bold = Number(style.fontWeight) >= 700 || style.fontWeight === 'bold';
    const min = fontSize >= 24 || bold && fontSize >= 56 / 3 ? 3 : 4.5;
    let worst;
    for (const point of points) {
      const colors = sample(node, point, ink), ratio = contrast(colors.fg, colors.bg);
      if (!worst || ratio < worst.ratio) worst = {...colors, ratio};
    }
    result.audited++;
    if (worst.ratio < min) result.issues.push({text: text.replace(/\s+/g, ' ').trim(), selector: pathOf(node), fg: hex(worst.fg), bg: hex(worst.bg), ratio: Number(worst.ratio.toFixed(6)), min});
  };
  const visit = node => {
    if (blocked(node)) return;
    const tag = node.localName.toLowerCase();
    if (tag === 'details' && !node.open) {
      const summary = [...node.children].find(child => child.localName === 'summary');
      if (summary) visit(summary);
      return;
    }
    if (tag === 'input') {
      if (!['hidden', 'checkbox', 'radio', 'range', 'color', 'file', 'image'].includes(node.type)) {
        const text = node.type === 'password' ? '•'.repeat(node.value.length) : node.value || node.placeholder;
        if (text?.trim()) inspect(node, text, [...node.getClientRects()], !node.value ? getComputedStyle(node, '::placeholder') : undefined);
      }
      return;
    }
    if (tag === 'textarea' || tag === 'select') {
      const text = tag === 'select' ? [...node.selectedOptions].map(option => option.textContent).join(' ') : node.value || node.placeholder;
      if (text?.trim()) inspect(node, text, [...node.getClientRects()], tag === 'textarea' && !node.value ? getComputedStyle(node, '::placeholder') : undefined);
      return;
    }
    // Only read a text node after its rendering ancestors pass the exclusions.
    for (const child of node.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) visit(child);
      else if (child.nodeType === Node.TEXT_NODE && child.textContent.trim()) {
        const range = document.createRange();
        range.selectNodeContents(child);
        inspect(node, child.textContent, [...range.getClientRects()]);
      }
    }
  };
  const roots = [...document.querySelectorAll(selector)];
  for (const root of roots) if (!roots.some(other => other !== root && other.contains(root))) visit(root);
  return result;
}
