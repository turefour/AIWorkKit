$git = 'E:\AIWorkKit\.tools\mingit\cmd\git.exe'
Push-Location 'E:\AIWorkKit'
& $git add -A
& $git -c user.name='CodeBuddy' -c user.email='codebuddy@local' commit -m "feat: flowing gradient theme + memcore three-tier blocks (2.4.0)" 2>&1 | Select-Object -Last 6
& $git --no-pager log --oneline -3
Write-Output '--- status ---'
& $git status --porcelain
Pop-Location
