$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$assets = Join-Path (Split-Path -Parent $PSScriptRoot) 'build'
[IO.Directory]::CreateDirectory($assets) | Out-Null

function New-RoundedPath([int]$Start, [int]$Size, [int]$Radius) {
    $path = [Drawing.Drawing2D.GraphicsPath]::new()
    $diameter = 2 * $Radius
    $end = $Start + $Size - $diameter
    $path.AddArc($Start, $Start, $diameter, $diameter, 180, 90)
    $path.AddArc($end, $Start, $diameter, $diameter, 270, 90)
    $path.AddArc($end, $end, $diameter, $diameter, 0, 90)
    $path.AddArc($Start, $end, $diameter, $diameter, 90, 90)
    $path.CloseFigure()
    return $path
}

function New-Brush([string]$Hex) {
    return [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($Hex))
}

function New-MDReaderIcon([int]$Size, [switch]$Document) {
    $bitmap = [Drawing.Bitmap]::new($Size, $Size, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $canvas = [Drawing.Graphics]::FromImage($bitmap)
    $canvas.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $canvas.Clear([Drawing.Color]::Transparent)
    $canvas.ScaleTransform($Size / 256.0, $Size / 256.0)

    if ($Document) {
        $canvas.ScaleTransform(1.34, 1.34)
        $canvas.TranslateTransform(-32, -29)
    } else {
        $plate = New-RoundedPath 8 240 52
        $surface = [Drawing.Drawing2D.LinearGradientBrush]::new(
            [Drawing.Rectangle]::new(8, 8, 240, 240),
            [Drawing.ColorTranslator]::FromHtml('#376C57'),
            [Drawing.ColorTranslator]::FromHtml('#183F32'),
            [Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal
        )
        $canvas.FillPath($surface, $plate)
    }

    $sheet = [Drawing.Drawing2D.GraphicsPath]::new()
    $sheet.AddArc(55, 42, 30, 30, 180, 90)
    $sheet.AddLine(70, 42, 153, 42)
    $sheet.AddLine(153, 42, 200, 89)
    $sheet.AddLine(200, 89, 200, 193)
    $sheet.AddArc(170, 178, 30, 30, 0, 90)
    $sheet.AddArc(55, 178, 30, 30, 90, 90)
    $sheet.CloseFigure()

    if (-not $Document) {
        $shade = [Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(96, 9, 35, 26))
        $canvas.TranslateTransform(0, 6)
        $canvas.FillPath($shade, $sheet)
        $canvas.TranslateTransform(0, -6)
    }

    $paper = New-Brush '#FFFDF3'
    $canvas.FillPath($paper, $sheet)
    $fold = New-Brush '#A8C8B4'
    $canvas.FillPolygon($fold, [Drawing.Point[]]@(
        [Drawing.Point]::new(153, 42),
        [Drawing.Point]::new(200, 89),
        [Drawing.Point]::new(153, 89)
    ))
    if ($Document) {
        $outline = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#819D90'), 3.5)
        $outline.LineJoin = [Drawing.Drawing2D.LineJoin]::Round
        $canvas.DrawPath($outline, $sheet)
    }

    $ink = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#255340'), 11)
    $ink.StartCap = [Drawing.Drawing2D.LineCap]::Round
    $ink.EndCap = [Drawing.Drawing2D.LineCap]::Round
    $ink.LineJoin = [Drawing.Drawing2D.LineJoin]::Round
    $canvas.DrawLines($ink, [Drawing.Point[]]@(
        [Drawing.Point]::new(81, 156),
        [Drawing.Point]::new(81, 110),
        [Drawing.Point]::new(104, 136),
        [Drawing.Point]::new(127, 110),
        [Drawing.Point]::new(127, 156)
    ))
    $canvas.DrawLine($ink, 163, 110, 163, 156)
    $canvas.DrawLines($ink, [Drawing.Point[]]@(
        [Drawing.Point]::new(147, 140),
        [Drawing.Point]::new(163, 156),
        [Drawing.Point]::new(179, 140)
    ))

    foreach ($resource in @($ink, $fold, $paper, $outline, $shade, $sheet, $surface, $plate, $canvas)) {
        if ($null -ne $resource) { $resource.Dispose() }
    }
    return $bitmap
}

function New-PngFrame([int]$Size, [switch]$Document) {
    $image = New-MDReaderIcon $Size -Document:$Document
    $stream = [IO.MemoryStream]::new()
    try {
        $image.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
        return [PSCustomObject]@{ Width = $Size; Bytes = $stream.ToArray() }
    } finally {
        $stream.Dispose()
        $image.Dispose()
    }
}

function Write-Ico([string]$Name, [switch]$Document) {
    $frames = foreach ($size in @(16, 20, 24, 32, 40, 48, 64, 128, 256)) {
        New-PngFrame $size -Document:$Document
    }

    $icon = [IO.BinaryWriter]::new([IO.File]::Create((Join-Path $assets $Name)))
    try {
        $icon.Write([uint16]0)
        $icon.Write([uint16]1)
        $icon.Write([uint16]$frames.Count)
        $offset = 6 + 16 * $frames.Count
        foreach ($frame in $frames) {
            $side = [byte]($frame.Width % 256)
            $icon.Write($side)
            $icon.Write($side)
            $icon.Write([uint16]0)
            $icon.Write([uint16]1)
            $icon.Write([uint16]32)
            $icon.Write([uint32]$frame.Bytes.Length)
            $icon.Write([uint32]$offset)
            $offset += $frame.Bytes.Length
        }
        foreach ($frame in $frames) {
            $icon.Write([byte[]]$frame.Bytes)
        }
    } finally {
        $icon.Dispose()
    }
}

function Write-BigEndian([IO.BinaryWriter]$Writer, [uint32]$Value) {
    $bytes = [BitConverter]::GetBytes($Value)
    if ([BitConverter]::IsLittleEndian) { [Array]::Reverse($bytes) }
    $Writer.Write($bytes)
}

function Write-DocumentIcns {
    $types = [ordered]@{ icp4 = 16; icp5 = 32; ic12 = 64; ic07 = 128; ic08 = 256; ic09 = 512; ic10 = 1024 }
    $frames = foreach ($type in $types.Keys) {
        [PSCustomObject]@{
            Type = $type
            Bytes = (New-PngFrame $types[$type] -Document).Bytes
        }
    }
    $total = 8
    foreach ($frame in $frames) { $total += 8 + $frame.Bytes.Length }
    $icon = [IO.BinaryWriter]::new([IO.File]::Create((Join-Path $assets 'md-document.icns')))
    try {
        $icon.Write([Text.Encoding]::ASCII.GetBytes('icns'))
        Write-BigEndian $icon $total
        foreach ($frame in $frames) {
            $icon.Write([Text.Encoding]::ASCII.GetBytes($frame.Type))
            Write-BigEndian $icon (8 + $frame.Bytes.Length)
            $icon.Write([byte[]]$frame.Bytes)
        }
    } finally {
        $icon.Dispose()
    }
}

[IO.File]::WriteAllBytes((Join-Path $assets 'icon.png'), (New-PngFrame 512).Bytes)
[IO.File]::WriteAllBytes((Join-Path $assets 'md-document.png'), (New-PngFrame 512 -Document).Bytes)
Write-Ico 'icon.ico'
Write-Ico 'md-document.ico' -Document
Write-DocumentIcns
