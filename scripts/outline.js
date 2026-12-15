/**
 * Outline of source files: what each one owns and where things are, without reading it whole.
 *
 *   node scripts/outline.js <file or folder> [more...] [--short]
 *
 * For a .js / .mjs file: its header comment, then every top-level function, class and constant with
 * its line range (* = exported), and the functions inside a top-level object. For .md and .css: the headings or
 * section comments with their lines. A folder means the files in it and below it.
 * --short leaves out the header's text after its first paragraph, for a first look at a whole folder.
 *
 * The parser, acorn, is installed with ESLint (npm run setup).
 * Then read only the lines needed: sed -n '120,180p' <file>.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { parse } from 'acorn';

const KINDS = ['.js', '.mjs', '.css', '.md'];
const args = process.argv.slice(2);
const short = args.includes('--short');
const targets = args.filter((a) => !a.startsWith('--'));

function filesIn(path) {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true })
    .filter((e) => e.name !== 'node_modules' && e.name !== 'dist' && e.name !== 'out' && !e.name.startsWith('.'))
    .sort((a, b) => a.isDirectory() - b.isDirectory() || a.name.localeCompare(b.name))
    .flatMap((e) => filesIn(join(path, e.name)))
    .filter((f) => KINDS.includes(extname(f)));
}

const clean = (text) => text.split('\n').map((l) => l.replace(/^\s*\*? ?/, '').trimEnd()).filter((l) => !/^\s*[=-]{8,}\s*$/.test(l));

function header(comments, firstCode) {
  const c = comments.find((x) => x.type === 'Block' && x.start <= firstCode);
  if (!c) return [];
  const lines = clean(c.value);
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  const end = lines.indexOf('');
  return short && end > 0 ? lines.slice(0, end) : lines;
}

const isFn = (n) => n && (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression');
const range = (n) => `${n.loc.start.line}-${n.loc.end.line}`;

function outlineJs(source) {
  const comments = [];
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true, allowHashBang: true, onComment: comments });
  const code = ast.body.find((n) => n.type !== 'ImportDeclaration');
  const out = header(comments, ast.body[0]?.start ?? source.length).map((l) => `  | ${l}`);
  const exported = new Set(ast.body.filter((n) => n.type === 'ExportNamedDeclaration').flatMap((n) => n.specifiers.map((s) => s.local.name)));
  const small = [];
  const add = (name, node, mark) => out.push(`  ${range(node).padEnd(10)}${mark}${name}`);
  if (!code) return out;
  for (const node of ast.body) {
    const d = node.type.startsWith('Export') && node.declaration ? node.declaration : node;
    const mark = (name) => (d !== node || exported.has(name) ? '* ' : '  ');
    if (d.type === 'FunctionDeclaration') add(`${d.id?.name ?? 'default'}(${d.params.map((p) => source.slice(p.start, p.end).replace(/\s+/g, ' ').slice(0, 40)).join(', ')})`, node, mark(d.id?.name));
    else if (d.type === 'ClassDeclaration') add(`class ${d.id?.name ?? 'default'}`, node, mark(d.id?.name));
    else if (d.type === 'VariableDeclaration') {
      for (const v of d.declarations) {
        const name = source.slice(v.id.start, v.id.end).replace(/\s+/g, ' ').slice(0, 60);
        const lines = v.loc.end.line - v.loc.start.line;
        if (mark(name) === '  ' && lines < 4 && !isFn(v.init)) small.push(name);
        else add(isFn(v.init) ? `${name}()` : name, v, mark(name));
        if (v.init?.type !== 'ObjectExpression') continue;
        for (const p of v.init.properties) {
          if (p.type === 'Property' && isFn(p.value) && p.loc.end.line > p.loc.start.line) out.push(`    ${range(p).padEnd(10)}  .${source.slice(p.key.start, p.key.end)}()`);
        }
      }
    }
  }
  if (small.length) out.push(`  small: ${small.join(', ')}`);
  return out;
}

function outlineText(source, ext) {
  let fenced = false;
  return source.split('\n').flatMap((line, i) => {
    if (ext === '.md' && line.startsWith('```')) fenced = !fenced;
    const hit = ext === '.md' ? !fenced && /^#{1,4} /.test(line) : /^\s*\/\*/.test(line);
    return hit ? [`  ${String(i + 1).padEnd(6)}${line.trim().slice(0, 110)}`] : [];
  });
}

if (!targets.length) {
  console.error('Usage: node scripts/outline.js <file or folder> [more...] [--short]');
  process.exit(1);
}
for (const file of targets.flatMap(filesIn)) {
  const source = readFileSync(file, 'utf8');
  console.log(`\n${file} (${source.split('\n').length} lines)`);
  const ext = extname(file);
  try {
    console.log((ext === '.js' || ext === '.mjs' ? outlineJs(source) : outlineText(source, ext)).join('\n'));
  } catch (e) {
    console.log(`  could not parse: ${e.message}`);
  }
}
