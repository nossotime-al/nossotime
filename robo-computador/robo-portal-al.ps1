# Robô do portal do Estado no computador do dono (22/12, dono: "Usa meu Chrome", "Pode montar").
# O portal da transparência de Alagoas não aceita a conexão da coleta de São Paulo, mas abre neste computador.
# Dono 22/12: "sem horário": o robô roda quando o Windows abre (instalar.bat põe um atalho na Inicializar), uma vez por
# dia; se já leu hoje, não lê de novo. Ele só LÊ o portal (pagamentos desde dez/2025,
# somados por empresa e órgão, e a lista de contratos) e manda para a entrada protegida do pente-fino.
# Não mexe em nada do computador além da pasta do robô. O registro fica em robo-portal-al.log, na mesma pasta.
param([switch]$AoLigar)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$pasta = Split-Path -Parent $MyInvocation.MyCommand.Path
$log = Join-Path $pasta 'robo-portal-al.log'
function Anota($t) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $t" | Out-File -FilePath $log -Append -Encoding utf8 }
$chave = (Get-Content (Join-Path $pasta 'chave.txt') -Raw).Trim()
$entrada = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/penteFino'
$portal = 'https://transparencia.al.gov.br'
$inst = 'governo-de-alagoas'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$cab = @{ 'X-Robo-Chave' = $chave }

function Manda($corpo) {
  $json = $corpo | ConvertTo-Json -Depth 6 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  for ($k = 1; $k -le 3; $k++) {
    try { return Invoke-RestMethod -Uri $entrada -Method Post -Headers $cab -ContentType 'application/json; charset=utf-8' -Body $bytes -TimeoutSec 120 }
    catch { if ($k -eq 3) { throw }; Start-Sleep -Seconds (10 * $k) }
  }
}
function Pagina($url) {
  for ($k = 1; $k -le 3; $k++) {
    try { return Invoke-RestMethod -Uri $url -Method Get -TimeoutSec 180 -UserAgent 'Mozilla/5.0 (Nosso Time, computador do dono)' }
    catch { if ($k -eq 3) { throw }; Start-Sleep -Seconds (15 * $k) }
  }
}

$marca = Join-Path $pasta 'ultima-leitura.txt'
$hoje = Get-Date -Format 'yyyy-MM-dd'
if ($AoLigar) {
  # ao ligar o computador: uma vez por dia, e espera a internet subir
  if ((Test-Path $marca) -and ((Get-Content $marca -Raw).Trim() -eq $hoje)) { exit 0 }
  Start-Sleep -Seconds 90
}
try {
  Anota 'começou'
  $t0 = Get-Date
  # 1) pagamentos: os meses que a entrada pede (os que faltam, mais o atual e o anterior)
  $meses = (Manda @{ inst = $inst; acao = 'meses' }).meses
  foreach ($mes in $meses) {
    $ini = [datetime]::ParseExact("$mes-01", 'yyyy-MM-dd', $null)
    $fim = $ini.AddMonths(1).AddDays(-1)
    if ($fim -gt (Get-Date)) { $fim = (Get-Date).Date }
    $linhas = New-Object System.Collections.ArrayList
    for ($off = 0; $off -lt 100000; $off += 500) {
      $q = "data_registro_dti_=$($ini.ToString('dd/MM/yyyy'))&data_registro_dtf_=$($fim.ToString('dd/MM/yyyy'))&visualizar=orgao_descricao&visualizar=nome_favorecido&valor=pago&limit=500&offset=$off"
      $r = Pagina "$portal/despesa/json-despesa-avancada-filtro/?$q"
      foreach ($l in $r.rows) { [void]$linhas.Add(@{ nome_favorecido = $l.nome_favorecido; orgao_descricao = $l.orgao_descricao; valor_pago = $l.valor_pago }) }
      if ($r.rows.Count -lt 500) { break }
    }
    $resp = Manda @{ inst = $inst; acao = 'pagos'; mes = $mes; linhas = $linhas }
    Anota "pagamentos $mes`: $($linhas.Count) linhas lidas, $($resp.linhas) empresas por órgão, total $($resp.total)"
  }
  # 1b) robô de filtro (dono 22/12: "Pode montar"): os mesmos meses por órgão, elemento e subelemento de despesa
  foreach ($mes in $meses) {
    $ini = [datetime]::ParseExact("$mes-01", 'yyyy-MM-dd', $null)
    $fim = $ini.AddMonths(1).AddDays(-1)
    if ($fim -gt (Get-Date)) { $fim = (Get-Date).Date }
    $linhas = New-Object System.Collections.ArrayList
    for ($off = 0; $off -lt 100000; $off += 500) {
      $q = "data_registro_dti_=$($ini.ToString('dd/MM/yyyy'))&data_registro_dtf_=$($fim.ToString('dd/MM/yyyy'))&visualizar=orgao_descricao&visualizar=descricao_natureza6&visualizar=descricao_natureza&valor=pago&limit=500&offset=$off"
      $r = Pagina "$portal/despesa/json-despesa-avancada-filtro/?$q"
      foreach ($l in $r.rows) { [void]$linhas.Add(@($l.orgao_descricao, $l.descricao_natureza6, $l.descricao_natureza, $l.valor_pago)) }
      if ($r.rows.Count -lt 500) { break }
    }
    $resp = Manda @{ inst = $inst; acao = 'tipos'; mes = $mes; linhas = $linhas }
    Anota "tipos de despesa $mes`: $($resp.linhas) linhas"
  }
  # 1c) contratações diretas e usos de ata do ano passado e deste (o portal só entrega 100 por vez)
  foreach ($lista in @(@('diretas', 'licitacao/json-contratacoes-diretas'), @('atas', 'licitacao/json-utilizacoes-arp'))) {
    $parte = 0; $buf = New-Object System.Collections.ArrayList; $n = 0
    foreach ($ano in @((Get-Date).Year - 1, (Get-Date).Year)) {
      for ($off = 0; $off -lt 30000; $off += 100) {
        $r = Pagina "$portal/$($lista[1])/?limit=100&offset=$off&ano=$ano"
        foreach ($l in $r.rows) { [void]$buf.Add($l) }
        if ($buf.Count -ge 1000) { [void](Manda @{ inst = $inst; acao = $lista[0]; parte = $parte; ultima = $false; linhas = @($buf) }); $n += $buf.Count; $parte++; $buf = New-Object System.Collections.ArrayList }
        if ($r.rows.Count -lt 100) { break }
      }
    }
    [void](Manda @{ inst = $inst; acao = $lista[0]; parte = $parte; ultima = $true; linhas = @($buf) }); $n += $buf.Count
    Anota "$($lista[0]): $n linhas"
  }
  # 2) contratos: a lista inteira, 500 por vez (o portal não deixa filtrar só os novos)
  $parte = 0; $nContratos = 0
  for ($off = 0; $off -lt 200000; $off += 500) {
    $r = Pagina "$portal/despesa/json-despesa-contratos/?limit=500&offset=$off"
    $ultima = ($r.rows.Count -lt 500)
    $resp = Manda @{ inst = $inst; acao = 'contratos'; parte = $parte; ultima = $ultima; linhas = @($r.rows) }
    $nContratos += $resp.contratos; $parte++
    if ($ultima) { break }
  }
  Anota "contratos: $nContratos em $parte partes"
  Set-Content -Path $marca -Value $hoje -Encoding ascii
  Anota "terminou em $([math]::Round(((Get-Date) - $t0).TotalMinutes, 1)) min"
} catch {
  Anota "falhou: $($_.Exception.Message)"
  exit 1
}
