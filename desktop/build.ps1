param([switch]$Test,[switch]$Stage)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
$version='1.0.3537.50'
$out='outputs\WuwaLogin'
if($Stage){$out='.cache\stage\WuwaLogin'}
$sdk='.cache\webview'
New-Item -ItemType Directory -Force -Path $out,'.cache' | Out-Null
if(!(Test-Path '.cache\webview.zip')){
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile .cache\webview.zip
}
if((Get-FileHash .cache\webview.zip).Hash -ne '5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA'){throw 'Invalid WebView2 package'}
if(!(Test-Path "$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll")){Expand-Archive .cache\webview.zip $sdk -Force}
$lib="$sdk\lib\net462\Microsoft.Web.WebView2"
Copy-Item "$lib.Core.dll","$lib.WinForms.dll","$sdk\runtimes\win-x64\native\WebView2Loader.dll",'index.html','LICENSES.txt' -Destination $out
Copy-Item "$sdk\LICENSE.txt" "$out\WebView2-LICENSE.txt"
Copy-Item "$sdk\NOTICE.txt" "$out\WebView2-NOTICE.txt"
Add-Type -AssemblyName System.Drawing
$img=[Drawing.Bitmap]::new(64,64)
$gfx=[Drawing.Graphics]::FromImage($img)
$gfx.SmoothingMode='AntiAlias'
$gfx.TranslateTransform(32,32)
$gfx.RotateTransform(-26)
$gfx.FillEllipse([Drawing.Brushes]::MidnightBlue,-26,-26,52,52)
$gfx.FillEllipse([Drawing.Brushes]::SkyBlue,-16,-16,32,32)
$pen=[Drawing.Pen]::new([Drawing.Color]::LightCyan,4)
$gfx.DrawEllipse($pen,-30,-7,60,14)
$gfx.FillEllipse([Drawing.Brushes]::White,12,-20,6,6)
$ico=[Drawing.Icon]::FromHandle($img.GetHicon())
$stream=[IO.File]::Create((Join-Path $PWD '.cache\ring.ico'))
$ico.Save($stream)
$stream.Dispose()
$gfx.Dispose()
$pen.Dispose()
$img.Dispose()
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:.cache\ring.ico "/out:$out\WuwaLogin.exe" /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll "/r:$lib.Core.dll" "/r:$lib.WinForms.dll" desktop\ShellLayer.cs desktop\Program.cs
if($LASTEXITCODE){throw 'Compilation failed'}
if($Test){
    $proc=Start-Process -FilePath (Resolve-Path "$out\WuwaLogin.exe").Path -WorkingDirectory (Resolve-Path .cache).Path -WindowStyle Hidden -ArgumentList '--self-test' -PassThru
    if(!$proc.WaitForExit(60000)){throw 'Self-test timeout'}
    Get-Content .cache\self-test.log
    if($proc.ExitCode){throw 'Self-test failed'}
}
if(Test-Path 'desktop\使用说明.txt'){Copy-Item 'desktop\使用说明.txt' $out}
Compress-Archive -Path $out -DestinationPath outputs\WuwaLogin-win-x64.zip -Force
