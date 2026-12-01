// Echo's independent ship-gate tally (integrator verification, not agent-reported)
const fs = require('fs');
const runs = fs.readdirSync('wire').filter(x => x.startsWith('golden-results')).sort();
const f = runs[runs.length - 1];
const rows = fs.readFileSync('wire/' + f, 'utf8').trim().split('\n').map(JSON.parse);
const tally = {};
rows.forEach(r => tally[r.status] = (tally[r.status] || 0) + 1);
console.log('latest run:', f);
console.log('all:', JSON.stringify(tally));
const certain = rows.filter(r => {
  const n = parseInt(r.id.slice(1), 10);
  return (n >= 1 && n <= 23) || (n >= 51 && n <= 60);
});
const ct = {};
certain.forEach(r => ct[r.status] = (ct[r.status] || 0) + 1);
console.log('certain-set 33 cases:', JSON.stringify(ct));
certain.filter(r => r.status !== 'pass').forEach(r =>
  console.log('FAIL', r.id, r.status, JSON.stringify(r).slice(0, 220)));
const uncertain = rows.filter(r => {
  const n = parseInt(r.id.slice(1), 10);
  return n >= 24 && n <= 50;
});
const ut = {};
uncertain.forEach(r => ut[r.status] = (ut[r.status] || 0) + 1);
console.log('uncertain-set 27 cases:', JSON.stringify(ut));
