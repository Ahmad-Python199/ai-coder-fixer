$src = "C:\Users\User\Downloads\ai-code-fixer"
$tmp = "C:\Users\User\Downloads\ai-code-fixer-github-temp"
$zip = "C:\Users\User\Downloads\ai-code-fixer-github.zip"

if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
if (Test-Path $zip) { Remove-Item -Force $zip }

# Copy project files
Copy-Item -Path $src -Destination $tmp -Recurse

# Remove private files and heavy folders from the temp copy
Remove-Item -Recurse -Force "$tmp\node_modules" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "$tmp\dist" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "$tmp\.git" -ErrorAction SilentlyContinue
Get-ChildItem -Path $tmp -Filter ".env*" | Where-Object { $_.Name -notmatch '\.example$' } | Remove-Item -Force -ErrorAction SilentlyContinue

# Create a dummy firebase-applet-config.json to hide real credentials
$dummyFirebase = @{
    apiKey = "YOUR_API_KEY"
    authDomain = "YOUR_PROJECT_ID.firebaseapp.com"
    projectId = "YOUR_PROJECT_ID"
    storageBucket = "YOUR_PROJECT_ID.appspot.com"
    messagingSenderId = "YOUR_MESSAGING_SENDER_ID"
    appId = "YOUR_APP_ID"
} | ConvertTo-Json

Set-Content -Path "$tmp\firebase-applet-config.json" -Value $dummyFirebase

# Zip the folder
Compress-Archive -Path "$tmp\*" -DestinationPath $zip

# Clean up temp folder
Remove-Item -Recurse -Force $tmp

Write-Host "CLEAN_ZIP_SUCCESS"
