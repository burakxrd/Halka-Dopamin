// Claude'un kural dosyalarini (CLAUDE.md, .claude/, .github/) degistirmesini
// yalnizca Burak'a (git kullanicisi burakxrd) birakir. Digerleri icin islemi reddeder.
// Bu bir hatirlatma kilididir, guvenlik siniri degildir: asil kontrol GitHub'daki
// "Kural dosyasi bekcisi" is akisidir, o her degisikligi Burak'a bildirir.
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const OWNERS = ['burakxrd'];
const PROTECTED = /(^|[\\/])(CLAUDE\.md$|\.claude[\\/]|\.github[\\/])/;
const BASH_TARGET = /(CLAUDE\.md|\.claude\/|\.github\/)/;
const BASH_WRITE = /(>|\btee\b|\bsed\s+-i|\bmv\b|\bcp\b|\brm\b|\bgit\s+(checkout|restore)\b)/;

const input = JSON.parse(await new Promise((resolve) => {
  let data = '';
  process.stdin.on('data', (c) => (data += c));
  process.stdin.on('end', () => resolve(data || '{}'));
}));

const gitConfig = (key) => {
  try {
    return execFileSync('git', ['config', key], { cwd: input.cwd || process.cwd(), encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
};

const isOwner = [gitConfig('user.name'), gitConfig('user.email')].some((v) => OWNERS.includes(v));
if (isOwner) process.exit(0);

const tool = input.tool_name;
const args = input.tool_input || {};
let blocked = false;
if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool)) {
  const file = args.file_path || args.notebook_path || '';
  const rel = path.relative(input.cwd || process.cwd(), file);
  blocked = PROTECTED.test(rel) && !rel.startsWith('..');
} else if (tool === 'Bash') {
  const cmd = args.command || '';
  blocked = BASH_TARGET.test(cmd) && BASH_WRITE.test(cmd);
}

if (blocked) {
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason:
        'CLAUDE.md, .claude/ ve .github/ dosyalarini sadece Burak degistirir. Bu dosyaya dokunma. ' +
        'Degisiklik onerini kullaniciya yaz; kullanici Burak\'a iletsin ya da TODO.md\'ye "Kural onerisi" olarak eklesin.',
    },
  }));
}
process.exit(0);
