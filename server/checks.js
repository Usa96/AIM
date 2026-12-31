// What can be checked without asking anyone: sizes, page references, sums and copying.
const OPS = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b };
const num = (t) => (t.endsWith('%') ? Number(t.slice(0, -1)) / 100 : Number(t));

function work(tokens) {
  const t = [...tokens];
  for (const ops of ['*/', '+-']) for (let i = 1; i < t.length;) {
    if (ops.includes(t[i])) t.splice(i - 1, 3, OPS[t[i]](t[i - 1], t[i + 1])); else i += 2;
  }
  return t[0];
}

/** Every plain sum in a text, such as "100 + 84 − 72 = 112", that doesn't add up. Sums with brackets are left to the reader. */
export function wrongSums(text) {
  const s = text.replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/[^\S\n]/g, ' ').replace(/(\d),(?=\d{3}\b)/g, '$1');
  const bad = [];
  for (const m of s.matchAll(/(\d+(?:\.\d+)?%?(?: *[-+*/] *\d+(?:\.\d+)?%?)+) *= *(-?\d+(?:\.\d+)?%?)/g)) {
    if (/[-+*/().\d] *$/.test(s.slice(0, m.index))) continue;
    const got = work(m[1].match(/\d+(?:\.\d+)?%?|[-+*/]/g).map((x) => (OPS[x] ? x : num(x))));
    const said = num(m[2]);
    const places = (m[2].match(/\.(\d+)/)?.[1].length || 0) + (m[2].endsWith('%') ? 2 : 0);
    if (!(Math.abs(got - said) <= 0.5001 * 10 ** -places)) bad.push(m[0].trim());
  }
  return bad;
}

const words = (t) => t.toLowerCase().normalize('NFKD').replace(/[’']/g, '').match(/[a-z0-9]+/g) || [];

/** Runs of `n` words that stand in the book in the same order. */
export function copied(texts, source, n = 10) {
  const book = ` ${words(source).join(' ')} `;
  const found = [];
  for (const t of texts) {
    const w = words(t);
    for (let i = 0; i + n <= w.length; i += 1) {
      const run = w.slice(i, i + n).join(' ');
      if (book.includes(` ${run} `)) { found.push(run); break; }
    }
  }
  return found;
}

const KINDS = ['idea', 'rows', 'work'];
const long = (name, t, max) => (typeof t !== 'string' || !t.trim() ? [`${name} is empty`] : t.length > max ? [`${name} is ${t.length} characters, the limit is ${max}`] : []);

export const textsOf = (d) => [d.title, ...d.steps.flatMap((s) => [...s.text, ...s.rows.flatMap((r) => [r.label, r.value]), s.key]),
  d.check.question, ...d.check.options, d.check.explanation, ...d.cards.flatMap((c) => [c.question, c.answer])];

/** What is wrong with a draft, in words its writer can act on. */
export function problems(d, { from, to, source }) {
  const p = [];
  if (!(d.last_page >= from && d.last_page <= to)) p.push(`last_page must be from ${from} to ${to}`);
  if (d.steps.map((s) => s.kind).join() !== KINDS.join()) p.push('steps must be idea, rows, work, in that order');
  p.push(...long('title', d.title, 56));
  d.steps.forEach((s, i) => {
    const at = `step ${i + 1}`;
    p.push(...long(`${at} key`, s.key, 150));
    s.text.forEach((t) => p.push(...long(`${at} text`, t, 280)));
    if (s.kind === 'rows') {
      if (s.rows.length < 3 || s.rows.length > 5) p.push(`${at} needs 3 to 5 rows`);
      if (s.text.length) p.push(`${at} takes rows only, no text`);
      s.rows.forEach((r) => p.push(...long(`${at} label`, r.label, 36), ...long(`${at} value`, r.value, 32)));
      if (s.rows.some((r) => r.amount != null) && s.rows.some((r) => !(r.amount >= 0))) p.push(`${at}: give every row an amount of 0 or more, or none of them`);
      if (new Set(s.rows.map((r) => r.label)).size < s.rows.length) p.push(`${at} has the same label twice`);
    } else {
      if (s.text.length < 1 || s.text.length > 3) p.push(`${at} needs 1 to 3 paragraphs`);
      if (s.rows.length) p.push(`${at} takes text only, no rows`);
      if (new Set(s.text).size < s.text.length) p.push(`${at} repeats a paragraph`);
    }
    if (!(s.page_from >= from && s.page_to >= s.page_from && s.page_to <= d.last_page)) p.push(`${at}: its pages must lie from ${from} to last_page`);
  });
  const c = d.check;
  if (c.options.length !== 3 || new Set(c.options.map((o) => o.trim().toLowerCase())).size !== 3) p.push('the check needs 3 different options');
  if (!c.options[c.answer]) p.push('check.answer must be 0, 1 or 2');
  p.push(...long('check question', c.question, 220), ...long('check explanation', c.explanation, 220));
  c.options.forEach((o) => p.push(...long('option', o, 64)));
  if (d.cards.length < 2 || d.cards.length > 3) p.push('give 2 or 3 cards');
  d.cards.forEach((x) => p.push(...long('card question', x.question, 160), ...long('card answer', x.answer, 260)));
  const texts = textsOf(d);
  wrongSums(texts.join('\n')).forEach((s) => p.push(`this sum is wrong: ${s}`));
  copied(texts, source).forEach((s) => p.push(`copied from the book, say it in your own words: "${s}"`));
  return p;
}
