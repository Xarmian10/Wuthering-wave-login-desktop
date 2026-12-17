param([switch]$Test,[switch]$Stage)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
& node build.mjs
if($LASTEXITCODE){throw 'Scene compilation failed'}
$version='1.0.3537.50'
$out='outputs\WuwaLogin'
if($Stage){$out='.cache\stage\WuwaLogin'}
$sdk='.cache\webview'
New-Item -ItemType Directory -Force -Path $out | Out-Null
if(!(Test-Path "$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll")){
    if(!(Test-Path '.cache\webview.zip')){
        Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile .cache\webview.zip
    }
    Expand-Archive .cache\webview.zip $sdk -Force
}
$lib="$sdk\lib\net462\Microsoft.Web.WebView2"
Copy-Item "$lib.Core.dll","$lib.WinForms.dll","$sdk\runtimes\win-x64\native\WebView2Loader.dll",'LICENSES.txt' -Destination $out
Copy-Item "$sdk\LICENSE.txt" "$out\WebView2-LICENSE.txt"
Copy-Item "$sdk\NOTICE.txt" "$out\WebView2-NOTICE.txt"
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:desktop\WuwaLogin.ico "/out:$out\WuwaLogin.exe" /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll "/r:$lib.Core.dll" "/r:$lib.WinForms.dll" '@.cache\resources.rsp' desktop\ShellLayer.cs desktop\SceneHost.cs desktop\DesktopVisibility.cs desktop\Program.cs
if($LASTEXITCODE){throw 'Compilation failed'}
if($Test){
    $proc=Start-Process -FilePath (Resolve-Path "$out\WuwaLogin.exe").Path -WorkingDirectory (Resolve-Path .cache).Path -WindowStyle Hidden -ArgumentList '--self-test' -PassThru
    if(!$proc.WaitForExit(120000)){throw 'Self-test timeout'}
    Get-Content .cache\self-test.log
    if($proc.ExitCode){throw 'Self-test failed'}
}
if(Test-Path 'desktop\使用说明.txt'){Copy-Item 'desktop\使用说明.txt' $out}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[IO.Compression.ZipArchive]::new([IO.File]::Create((Join-Path $PWD 'outputs\WuwaLogin-1.4.x-win-x64.zip')),[IO.Compression.ZipArchiveMode]::Create)
try{
    foreach($file in @('WuwaLogin.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll',
        'WebView2Loader.dll','LICENSES.txt','WebView2-LICENSE.txt','WebView2-NOTICE.txt','使用说明.txt')){
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $out $file),"WuwaLogin/$file") | Out-Null
    }
}finally{$zip.Dispose()}
