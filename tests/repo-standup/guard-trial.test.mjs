// The ordinary commands a real-SOW trial was refused (G1 to G6 in the trial-fixes
// spec), and the nearby forms that hide a push or a protected path, which stay denied.
import { test } from 'node:test';
import { fakeRepo, allowed, denied } from './helpers.mjs';

const PS = 'PowerShell';

test('G1: a Bash ANSI-C string is decoded, and only one naming git or push is denied', () => {
  allowed("git status && grep -c $'\\r' a.txt");
  allowed("printf $'a\\tb\\n'");
  denied("git $'\\x70ush' origin main");
  denied("$'\\x67it' status");
  denied("rm -rf $'.gi\\x74'");
  // Names neither git nor push, so the path rules judge the decoded text.
  denied("rm -rf $'.cl\\x61ude'");
});

test('G2: interpreter code is matched on whole words', () => {
  allowed(`python -c "import json; rows=[r for r in json.load(open('r.json')) if r['isSystem']]; print(len(rows))"`);
  allowed("python - <<'EOF'\nimport json\nprint({\"isSystem\": True, \"digit\": 1})\nEOF");
  denied(`python -c "import os; os.system('ls')"`);
  denied(`python -c "import subprocess; subprocess.run(['ls'])"`);
  denied(`node -e "require('child_process').execSync('ls')"`);
});

test('G3: .push( as a method does not name push when the line names no git', () => {
  allowed(`node -e "const a=[]; a.push(1); console.log(a.length)"`);
  allowed("cat > x.py <<'EOF'\nsrc = 'rows.push(row)'\nEOF");
  denied(`node -e "require('simple-git')().push('origin','main')"`);
  denied(`git status; node -e "const a=[]; a.push(1)"`);
  denied(`node -e "const p = 'push'"`);
  denied('npm run push');
});

test('G4: an interpreter code string gets the literal path checks, not the glob check', () => {
  allowed(`node -e "const s=require('fs').readFileSync('api/v1.json','utf8'); console.log(s.match(/.*/)[0], Object.keys(JSON.parse(s))[0])"`);
  allowed(`python -c "import re; print(re.findall(r'.*x', 'ax'))"`);
  denied(`node -e "require('fs').writeFileSync('.claude/repo-standup/client-repo','x')"`);
});

test('G5: a double-quoted variable path with a literal last component runs that file', () => {
  allowed('S=/tmp/s; "$S/waitlog.sh" check.log');
  allowed('"${DIR}/run.sh" a b');
  denied('$S/waitlog.sh check.log');
  denied('"$D/git" status');
  denied('"$D/bash" -c ls');
  denied('"$D/node" -e 1');
  denied('"$D"');
  denied('"$D/$F"');
});

test('G6: a PowerShell statement led by an expression is allowed unless the line names git, push or a code runner', () => {
  allowed('Get-Location | Select-Object Path; dotnet build; "exit: $LASTEXITCODE"', fakeRepo(), PS);
  allowed('$s = Get-Process; $s.Count', fakeRepo(), PS);
  allowed('Get-Process | ForEach-Object { [math]::Round($_.CPU, 1) }', fakeRepo(), PS);
  allowed('Get-ChildItem | % { $_.Name }', fakeRepo(), PS);
  denied('$x.Invoke()', fakeRepo(), PS);
  denied('. $x', fakeRepo(), PS);
  denied("$g = 'git'; $g", fakeRepo(), PS);
  denied('"$(git push origin x)"', fakeRepo(), PS);
  denied("[scriptblock]::Create('ls').Invoke()", fakeRepo(), PS);
  denied('$x', fakeRepo()); // Bash keeps the rule
});

test('G6: the call and dot-source operators still run their operand as a command', () => {
  // & before a quoted path runs it, so the code string is still judged.
  denied('& "C:\\tools\\pwsh.exe" -Command "Remove-Item -Recurse .claude"', fakeRepo(), PS);
  denied('$out = & $cmd', fakeRepo(), PS);
  denied('$out = . $cmd', fakeRepo(), PS);
  denied('. (Get-Command x)', fakeRepo(), PS);
  denied('. { Get-Date }', fakeRepo(), PS);
  allowed('. .\\build.ps1', fakeRepo(), PS);
});
