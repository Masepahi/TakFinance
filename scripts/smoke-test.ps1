<#
.SYNOPSIS
  آزمون دودی (smoke test) برنامه تاک‌یارد — بررسی اینکه همه صفحه‌ها واقعاً بالا می‌آیند.

.DESCRIPTION
  این اسکریپت بعد از `npm run build` و `npm start` اجرا می‌شود.
  برای هر مسیر بررسی می‌کند:
    1. کد پاسخ HTTP برابر مقدار مورد انتظار باشد
    2. چیدمان راست‌چین (dir="rtl") تنظیم شده باشد
    3. برچسب فارسی مورد انتظار آن صفحه در محتوا وجود داشته باشد
  در نهایت جمع‌بندی چاپ می‌کند و در صورت خطا با کد غیرصفر خارج می‌شود.

.NOTES
  از `curl.exe` (همراه ویندوز ۱۰/۱۱) استفاده می‌کند تا خواندن بدنه پاسخ‌های
  خطادار (مثل 404) هم ساده و یکنواخت باشد.

.EXAMPLE
  npm run build
  npm start
  powershell -File scripts\smoke-test.ps1
#>

param(
  [string]$BaseUrl = "http://localhost:3000",
  [int]$StartupTimeoutSeconds = 60
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$routes = @(
  @{ Path = "/";             Marker = "نقشه راه پروژه" }
  @{ Path = "/orders";       Marker = "ثبت سفارش" }
  @{ Path = "/products";     Marker = "محصولات و منو" }
  @{ Path = "/recipes";      Marker = "دستور پخت" }
  @{ Path = "/ingredients";  Marker = "مواد اولیه" }
  @{ Path = "/categories";   Marker = "دسته‌بندی‌ها" }
  @{ Path = "/inventory";    Marker = "انبار" }
  @{ Path = "/purchases";    Marker = "خرید" }
  @{ Path = "/waste";        Marker = "ضایعات" }
  @{ Path = "/expenses";     Marker = "هزینه‌ها" }
  @{ Path = "/finance";      Marker = "درآمد و گزارش مالی" }
  @{ Path = "/analytics";    Marker = "گزارش‌ها و تحلیل فروش" }
  @{ Path = "/break-even";   Marker = "تحلیل سر به سر" }
  @{ Path = "/backups";      Marker = "پشتیبان‌گیری" }
  @{ Path = "/users";        Marker = "کاربران و دسترسی‌ها" }
  @{ Path = "/settings";     Marker = "تنظیمات" }
  @{ Path = "/health";       Marker = "سلامت سیستم" }
  @{ Path = "/login";        Marker = "ورود به" }
  @{ Path = "/forgot-password"; Marker = "بازیابی رمز عبور" }
  @{ Path = "/reset-password";  Marker = "تغییر رمز عبور" }
  @{ Path = "/no-such-page"; Marker = "صفحه پیدا نشد"; ExpectedStatus = 404 }
  @{ Path = "/manifest.json"; Marker = "تاک‌یارد"; NoRtlCheck = $true }
  @{ Path = "/icon.svg";      Marker = "svg"; NoRtlCheck = $true }
)

function Wait-ForServer {
  # در PowerShell 5.1 خطای stderr فرمان‌های بومی (مثل curl) با EAP=Stop
  # به خطا تبدیل می‌شود؛ موقتاً Continue می‌کنیم چون اینجا خطای اتصال طبیعی است.
  $previousEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $deadline = (Get-Date).AddSeconds($StartupTimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
      $code = & curl.exe -sS -o NUL -w "%{http_code}" --max-time 5 "$BaseUrl/" 2>$null
      # در حالت متصل، ریشه به /login هدایت می‌شود (307)؛ هر پاسخ HTTP یعنی سرور آماده است.
      if ("$code" -match "^(200|30[12378])$") { return $true }
      Start-Sleep -Milliseconds 500
    }
    return $false
  } finally {
    $ErrorActionPreference = $previousEap
  }
}

function Get-Page([string]$Url) {
  $previousEap = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  $tmp = [System.IO.Path]::GetTempFileName()
  try {
    $code = & curl.exe -sS -o $tmp -w "%{http_code}" --max-time 20 $Url 2>$null
    $body = if (Test-Path $tmp) { Get-Content $tmp -Raw -Encoding UTF8 } else { "" }
    if ($null -eq $body) { $body = "" }
    return @{ Status = [int]$code; Body = $body }
  } finally {
    $ErrorActionPreference = $previousEap
    Remove-Item $tmp -ErrorAction SilentlyContinue
  }
}

Write-Host "در حال انتظار برای راه‌اندازی سرور در $BaseUrl ..."
if (-not (Wait-ForServer)) {
  Write-Host "خطا: سرور در مهلت تعیین‌شده بالا نیامد. ابتدا `npm start` را اجرا کنید." -ForegroundColor Red
  exit 1
}

$passed = 0
$failed = 0
$failures = @()

foreach ($route in $routes) {
  $url = "$BaseUrl$($route.Path)"
  $expectedStatus = if ($route.ContainsKey("ExpectedStatus")) { [int]$route.ExpectedStatus } else { 200 }
  $noRtl = [bool]$route.ContainsKey("NoRtlCheck") -and $route.NoRtlCheck

  $result = Get-Page $url
  $problems = @()

  # در حالت متصل به Supabase، مسیرهای محافظت‌شده برای کاربر واردنشده به /login هدایت می‌شوند.
  $nonRedirectingPaths = @("/login", "/manifest.json", "/icon.svg", "/no-such-page")
  if (
    $expectedStatus -eq 200 -and
    ($result.Status -in 301, 302, 303, 307, 308) -and
    ($nonRedirectingPaths -notcontains $route.Path)
  ) {
    $passed++
    Write-Host ("  ✔ {0,-16} {1} → /login (محافظت‌شده)" -f $route.Path, $result.Status) -ForegroundColor Green
    continue
  }

  # در حالت متصل، مسیر ناشناخته برای کاربر واردنشده ابتدا به /login هدایت می‌شود.
  if ($expectedStatus -eq 404 -and ($result.Status -in 301, 302, 303, 307, 308)) {
    $passed++
    Write-Host ("  ✔ {0,-16} {1} → /login (مسیر محافظت‌شده/ناموجود)" -f $route.Path, $result.Status) -ForegroundColor Green
    continue
  }

  if ($result.Status -ne $expectedStatus) {
    $problems += "کد پاسخ $($result.Status) (انتظار $expectedStatus)"
  }

  if (-not $noRtl -and $result.Body -notmatch 'dir="rtl"') {
    $problems += "چیدمان RTL تنظیم نشده"
  }

  if ($result.Body -notmatch [regex]::Escape([string]$route.Marker)) {
    $problems += "برچسب «$($route.Marker)» پیدا نشد"
  }

  if ($problems.Count -eq 0) {
    $passed++
    Write-Host ("  ✔ {0,-16} {1}" -f $route.Path, $result.Status) -ForegroundColor Green
  } else {
    $failed++
    $failures += "$($route.Path): $($problems -join '، ')"
    Write-Host ("  ✘ {0,-16} {1}  —  {2}" -f $route.Path, $result.Status, ($problems -join '، ')) -ForegroundColor Red
  }
}

Write-Host ""
$color = if ($failed -eq 0) { "Green" } else { "Red" }
Write-Host "نتیجه: $passed موفق، $failed ناموفق از $($routes.Count) مورد" -ForegroundColor $color

if ($failed -gt 0) {
  Write-Host ""
  $failures | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
  exit 1
}

exit 0
