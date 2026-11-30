<#
Copies the backend and the result files it reads into a Hugging Face Docker Space and pushes it.

    .\deploy\huggingface\sync-space.ps1 -Space your-hf-username/insider-threat-api

The Space's git checkout is kept outside the project, under D:\DevCache\hf-spaces.
On the first push Git asks for your Hugging Face username and an access token with write access.
#>
param(
    [Parameter(Mandatory)] [string] $Space,
    [string] $WorkRoot = "D:\DevCache\hf-spaces"
)
$ErrorActionPreference = "Stop"

$project = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$name = ($Space -split "/")[-1]
$target = Join-Path $WorkRoot $name

if (-not (Test-Path (Join-Path $target ".git"))) {
    New-Item -ItemType Directory -Force $WorkRoot | Out-Null
    git clone "https://huggingface.co/spaces/$Space" $target
    if ($LASTEXITCODE) { throw "git clone failed" }
}

# Start from a clean tree so files removed from the project disappear from the Space too.
Get-ChildItem $target -Force | Where-Object Name -ne ".git" | Remove-Item -Recurse -Force

Copy-Item (Join-Path $PSScriptRoot "Dockerfile"), (Join-Path $PSScriptRoot "README.md"), (Join-Path $PSScriptRoot ".gitattributes") $target

New-Item -ItemType Directory -Force (Join-Path $target "backend") | Out-Null
Copy-Item (Join-Path $project "backend\requirements.txt") (Join-Path $target "backend")
Copy-Item (Join-Path $project "backend\app") (Join-Path $target "backend") -Recurse
Get-ChildItem (Join-Path $target "backend\app") -Recurse -Directory -Filter "__pycache__" | Remove-Item -Recurse -Force

# Only the files backend/app/core/config.py points at (the API reads nothing else from results/).
$results = @(
    "risk\daily_risk_assessment.csv",
    "risk\integrated_user_day_results.csv",
    "risk\risk_contributing_factors.csv",
    "risk\user_risk_summary.csv",
    "risk\risk_assessment_config.json",
    "clustering\clustering_evaluation.json",
    "association\association_rules_all.csv",
    "association\association_rules_filtered.csv",
    "association\association_rules_distinct.csv",
    "association\association_rules_top.csv",
    "association\association_rules_funnel.csv",
    "association\scoring_patterns.csv",
    "association\frequent_itemsets.csv",
    "analytics\hourly_activity.csv",
    "evaluation\evaluation_summary.json",
    "evaluation\insider_ranking.csv"
)
foreach ($file in $results) {
    $source = Join-Path $project "results\$file"
    $destination = Join-Path $target "results\$file"
    New-Item -ItemType Directory -Force (Split-Path $destination) | Out-Null
    Copy-Item $source $destination
}

Push-Location $target
try {
    git lfs install --local | Out-Null
    git add -A
    git diff --cached --quiet
    if ($LASTEXITCODE -eq 0) { Write-Host "Space is already up to date."; return }
    $commit = git -C $project rev-parse --short HEAD
    git commit -m "Sync backend from project commit $commit"
    git push
    if ($LASTEXITCODE) { throw "git push failed" }
    Write-Host "Pushed. The Space rebuilds at https://huggingface.co/spaces/$Space"
}
finally {
    Pop-Location
}
