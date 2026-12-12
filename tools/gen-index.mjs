// 生成市场索引源 index.json
// 用法：node tools/gen-index.mjs <owner> <repo> <commitSha>
import fs from 'node:fs';
import path from 'node:path';

const [owner, repo, commit] = process.argv.slice(2);
if (!owner || !repo || !/^[0-9a-f]{40}$/.test(commit || '')) {
  console.error('用法: node tools/gen-index.mjs <owner> <repo> <40位commit>');
  process.exit(1);
}

const root = path.resolve(process.cwd(), 'plugins');
const plugins = [];

for (const dir of fs.readdirSync(root, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const pkgPath = path.join(root, dir.name, 'package.json');
  if (!fs.existsSync(pkgPath)) continue;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const compat = pkg?.dsh?.compatibility?.dsh || '>=0.2.1-rc.1 <0.3.0';
  plugins.push({
    name: pkg.name,
    title: { en: pkg.name, zh: pkg.name },
    description: {
      en: /[\u4e00-\u9fff]/.test(pkg.description || '')
        ? `DSH plugin ${pkg.name} (Chinese description follows in zh)`
        : pkg.description || pkg.name,
      zh: pkg.description || pkg.name,
    },
    author: pkg.author?.name || pkg.author || owner,
    versions: [
      {
        version: pkg.version,
        publishTimestamp: Math.floor(Date.now() / 1000),
        source: {
          type: 'git',
          url: `https://github.com/${owner}/${repo}`,
          commit,
          path: `plugins/${dir.name}`,
        },
        engines: { dsh: compat },
      },
    ],
    defaultVersion: pkg.version,
  });
}

const index = {
  format: 1,
  title: { en: 'CJ DSH plugins', zh: 'CJ 的 DSH 插件源' },
  description: {
    en: 'Locally authored DSH plugins published as installable market entries.',
    zh: '本机自研的 DSH 插件，作为市场可安装条目发布。',
  },
  plugins,
};

fs.writeFileSync(path.resolve(process.cwd(), 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(`已生成 index.json，共 ${plugins.length} 个插件`);
for (const p of plugins) console.log(` - ${p.name}@${p.versions[0].version}`);
