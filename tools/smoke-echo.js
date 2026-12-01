// Echo's smoke pass: CLI end-to-end + uncertain-fail characterization
const { execFileSync } = require('child_process');
const fs = require('fs');

const runs = fs.readdirSync('wire').filter(x => x.startsWith('golden-results')).sort();
const rows = fs.readFileSync('wire/' + runs[runs.length - 1], 'utf8').trim().split('\n').map(JSON.parse);
console.log('--- uncertain fails ---');
rows.filter(r => r.status === 'fail').forEach(r => console.log(r.id, '|', JSON.stringify(r).slice(0, 200)));

console.log('--- CLI smoke 1: telescope query, possessive answer ---');
try {
  const out = execFileSync('node', ['src/cli.js', 'I saw the man with the telescope'], {
    input: '2\n', timeout: 30000,
    encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']
  });
  console.log(out.split('\n').filter(l => l.trim()).slice(-6).join('\n'));
} catch (e) { console.log('exit', e.status, '| stdout tail:', (e.stdout || '').split('\n').filter(Boolean).slice(-4).join(' / '), '| stderr:', (e.stderr || '').slice(0, 150)); }

console.log('--- CLI smoke 2: clean committed case ---');
try {
  const out = execFileSync('node', ['src/cli.js', 'I gave the book to Mary'], { timeout: 30000, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  console.log(out.split('\n').filter(l => l.trim()).slice(-4).join('\n'));
} catch (e) { console.log('exit', e.status, '|', (e.stdout || '').slice(-200), '|', (e.stderr || '').slice(0, 120)); }
