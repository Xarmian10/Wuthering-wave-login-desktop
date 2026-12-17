$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$version = (Get-Content -Raw -LiteralPath "$root/package.json" | ConvertFrom-Json).version
$folder = "WuwaLogin-$version"
$source = "$root/outputs/$folder"
$target = "$root/outputs/WuwaLogin-win-x64.zip"
$temp = "$root/.cache/v2/$folder.zip"
$files = @(
    'WuwaLogin.exe', 'GraphicsEngineD3D11.dll', '使用说明.txt', 'LICENSES.txt',
    'Diligent-LICENSE.txt', 'WebView2-LICENSE.txt', 'WebView2-NOTICE.txt'
)
$files += Get-ChildItem -LiteralPath "$source/assets" -File |
    Where-Object Extension -In '.cso','.ib','.vb','.jpg','.png','.rgba' |
    Sort-Object Name | ForEach-Object { "assets/$($_.Name)" }

$zip = [IO.Compression.ZipArchive]::new([IO.File]::Create($temp), [IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in $files) {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $zip, "$source/$file", "$folder/$file", [IO.Compression.CompressionLevel]::Optimal
        ) | Out-Null
    }
} finally {
    $zip.Dispose()
}
Move-Item -LiteralPath $temp -Destination $target -Force
Write-Output "Created $target"
