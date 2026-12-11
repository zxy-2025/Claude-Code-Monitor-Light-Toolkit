import io, subprocess, sys
exe = r"C:\Program Files\WindowsApps\OpenAI.Codex_26.1201.5006.0_x64__2p2nqsd0c76g0\app\resources\codex.exe"
patch = io.open(r"artifacts\fix-range.patch", encoding="utf-8").read()
r = subprocess.run([exe, "--codex-run-as-apply-patch", patch], capture_output=True, text=True, encoding="utf-8", errors="replace")
print("exit", r.returncode)
print(r.stdout[-2000:])
print(r.stderr[-2000:])
