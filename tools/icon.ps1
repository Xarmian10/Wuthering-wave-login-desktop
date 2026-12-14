# Optional icon rebuild for Windows. Normal builds use the checked-in multi-size ICO.
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force -Path .cache | Out-Null
& ffmpeg -loglevel error -y -i desktop/logo.webp -frames:v 1 .cache/logo-source.png
if($LASTEXITCODE){throw 'Could not decode desktop/logo.webp'}

# The mark is black on transparent pixels. Give it a light tile so it stays
# visible on a dark taskbar. Its optical centre is at 41% of the source width.
$source=[Drawing.Bitmap]::new((Join-Path $PWD '.cache/logo-source.png'))
$frames=foreach($size in 16,20,24,32,40,48,64,96,128,256){
    $bitmap=[Drawing.Bitmap]::new($size,$size)
    $g=[Drawing.Graphics]::FromImage($bitmap)
    $g.SmoothingMode='AntiAlias'
    $g.InterpolationMode='HighQualityBicubic'
    $g.PixelOffsetMode='Half'
    $tile=[Drawing.Drawing2D.GraphicsPath]::new()
    $d=[int][Math]::Round(.38*$size)
    $tile.AddArc(0,0,$d,$d,180,90)
    $tile.AddArc(($size-$d),0,$d,$d,270,90)
    $tile.AddArc(($size-$d),($size-$d),$d,$d,0,90)
    $tile.AddArc(0,($size-$d),$d,$d,90,90)
    $tile.CloseFigure()
    $g.FillPath([Drawing.Brushes]::White,$tile)
    $side=$size*.88
    $g.DrawImage($source,[Drawing.RectangleF]::new($size*.5-$side*.41,($size-$side)/2,$side,$side))
    $bytes=[IO.MemoryStream]::new()
    $bitmap.Save($bytes,[Drawing.Imaging.ImageFormat]::Png)
    [pscustomobject]@{Size=$size; Data=$bytes.ToArray()}
    $bytes.Dispose()
    $tile.Dispose()
    $g.Dispose()
    $bitmap.Dispose()
}
$source.Dispose()
# Windows ICO directory followed by one PNG payload per display scale.
$writer=[IO.BinaryWriter]::new([IO.File]::Create((Join-Path $PWD 'desktop/WuwaLogin.ico')))
try{
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]$frames.Count)
    $offset=6+16*$frames.Count
    foreach($frame in $frames){
        $edge=[byte]($frame.Size%256)
        $writer.Write($edge)
        $writer.Write($edge)
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]32)
        $writer.Write([uint32]$frame.Data.Length)
        $writer.Write([uint32]$offset)
        $offset+=$frame.Data.Length
    }
    foreach($frame in $frames){$writer.Write([byte[]]$frame.Data)}
}finally{$writer.Dispose()}
