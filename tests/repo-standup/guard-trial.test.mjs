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
  // Octal, \u, \U and \c escapes decode too.
  denied("git $'\\160ush' origin main");
  denied("git $'\\u0070ush' origin main");
  denied("git $'\\U00000070ush' origin main");
  denied("git $'push' origin main");
  allowed("printf $'\\cA'");
});

test('G2: interpreter code is matched on words, not on any substring', () => {
  allowed(`python -c "import json; rows=[r for r in json.load(open('r.json')) if r['isSystem']]; print(len(rows))"`);
  allowed("python - <<'EOF'\nimport json\nprint({\"isSystem\": True, \"digit\": 1})\nEOF");
  denied(`python -c "import os; os.system('ls')"`);
  denied(`python -c "import subprocess; subprocess.run(['ls'])"`);
  denied(`node -e "require('child_process').execSync('ls')"`);
  // subprocess and spawn count inside an identifier.
  denied(`python -c "import asyncio; asyncio.run(asyncio.create_subprocess_shell('ls'))"`);
  denied(`python -c "import os; os.posix_spawn('/bin/ls', ['ls'], {})"`);
  // A code flag after an option this doesn't know is still found.
  denied(`node --stack-size 100 -e "require('child_process').execSync('ls')"`);
});

test('G3: .push( as a method does not name push when the line names no git', () => {
  allowed(`node -e "const a=[]; a.push(1); console.log(a.length)"`);
  allowed("cat > x.py <<'EOF'\nsrc = 'rows.push(row)'\nEOF");
  denied(`node -e "require('simple-git')().push('origin','main')"`);
  denied(`git status; node -e "const a=[]; a.push(1)"`);
  denied(`node -e "const p = 'push'"`);
  denied('npm run push');
  // A remote, a URL or a pure-Python git library names a push target.
  denied(`python -c "from dulwich import porcelain; porcelain.push('.', 'x')"`);
  denied(`node -e "r.remotes.push(1)"`);
  denied(`node -e "refs.push('origin')"`);
  allowed(`node -e "Array.prototype.push.call(a, 1)"`);
  allowed(`node -e "[].push.apply(a, b)"`);
});

test('G4: an interpreter code string gets the literal path checks, not the glob check', () => {
  allowed(`node -e "const s=require('fs').readFileSync('api/v1.json','utf8'); console.log(s.match(/.*/)[0], Object.keys(JSON.parse(s))[0])"`);
  allowed(`python -c "import re; print(re.findall(r'.*x', 'ax'))"`);
  denied(`node -e "require('fs').writeFileSync('.claude/repo-standup/client-repo','x')"`);
  // A double-quoted code string still expands a variable; a single-quoted one doesn't.
  denied(`node -e "require('fs').writeFileSync('./.claude/$x','{}')"`);
  allowed(`node -e 'require("fs").writeFileSync("./.claude/$x","{}")'`);
  // After a script, -e is the script's argument: the glob check holds.
  denied('node x.js -e .claude/*');
  // A code flag after an option this doesn't know still gets the literal scan.
  denied(`node --title x -e "require('fs').writeFileSync('.git/x','')"`);
  // .git above also names git; this one reaches only the literal scan.
  denied(`node --title x -e "require('fs').writeFileSync('.claude/settings.json','')"`);
  // A known option's value doesn't end the options, so the code string is relaxed.
  allowed(`python -X utf8 -c "import re; print(re.findall(r'.*x', 'ax'))"`);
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
  // A wrapper's own command word is judged too.
  denied('"$D/xargs" ls');
  denied('"$D/sudo" ls');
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
  // COM and .NET members that run a program, and Process with nothing else named.
  denied("$w = New-Object -ComObject WScript.Shell; $w.Run('notepad')", fakeRepo(), PS);
  denied('$p.Start()', fakeRepo(), PS);
  denied('$x = $y.Process', fakeRepo(), PS);
});

test('G6: the call and dot-source operators still run their operand as a command', () => {
  // & before a quoted path runs it, so the code string is still judged.
  denied('& "C:\\tools\\pwsh.exe" -Command "Remove-Item -Recurse .claude"', fakeRepo(), PS);
  denied('$out = & $cmd', fakeRepo(), PS);
  denied('$out = . $cmd', fakeRepo(), PS);
  denied('. (Get-Command x)', fakeRepo(), PS);
  denied('. { Get-Date }', fakeRepo(), PS);
  denied('. "$x"', fakeRepo(), PS);
  allowed('. .\\build.ps1', fakeRepo(), PS);
});

test('nested code led by a variable or expression is denied, unless an outer Bash single-quoted it', () => {
  // The outer shell expands the code word, and the inner shell runs the result.
  denied('cmd /c $a', fakeRepo(), PS);
  denied('pwsh -c $a', fakeRepo(), PS);
  denied("$a='gi'+'t';$b='pu'+'sh'; cmd /c $a $b origin feature", fakeRepo(), PS);
  denied('pwsh -c "$X"');
  denied('pwsh -c "$(cat c.txt)"');
  denied('bash -c "\\"$D/run.sh\\" a"');
  // Inside expanded code, an inner single-quoted word was expanded too.
  denied(`bash -c "pwsh -c '$a'"`);
  // An assignment leads with a variable too.
  denied("$x='gi'+'t pu'+'sh --force origin f; $null'; pwsh -c \"$x = Get-Date\"", fakeRepo(), PS);
  allowed("pwsh -c '$s = Get-Process; $s.Count'");
  allowed(`bash -c '"$D/run.sh" a'`);
  allowed('$s = Get-Process; $s.Count', fakeRepo(), PS);
});

test('a PowerShell array argument is split into paths', () => {
  denied("[IO.File]::WriteAllText('.claude/settings.local.json', '{}')", fakeRepo(), PS);
  denied('Set-Content -Path x,.claude/settings.local.json -Value y', fakeRepo(), PS);
  denied('Get-Content a,.git/config', fakeRepo(), PS);
  denied(`"x$([IO.File]::WriteAllText('.claude/settings.local.json','{}'))"`, fakeRepo(), PS);
  denied(`"x$([IO.File]::WriteAllText('.claude/settings.local.json','y'))"`, fakeRepo(), PS);
  allowed('Get-Content a,b', fakeRepo(), PS);
  allowed('Write-Output (1,2)', fakeRepo(), PS);
});

test('CreateProcess with any suffix in interpreter code counts as process spawning', () => {
  denied(`python -c "import ctypes; ctypes.windll.kernel32.CreateProcessW(None, 'x')"`);
  denied(`python -c "import ctypes; ctypes.windll.advapi32.CreateProcessAsUserW(None, 'x')"`);
});

test('ShellExecute and WinExec in interpreter code count as process spawning', () => {
  denied(`python -c "import ctypes; ctypes.windll.shell32.ShellExecuteW(None, 'open', 'x', None, None, 1)"`);
  denied(`python -c "import ctypes; ctypes.windll.shell32.ShellExecute(0, 'open', 'x')"`);
  denied(`python -c "import ctypes; ctypes.windll.kernel32.WinExec(b'x', 1)"`);
});
