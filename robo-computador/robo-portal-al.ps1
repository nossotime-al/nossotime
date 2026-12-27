# Robo do portal do Estado no computador do dono (Nosso Time). So LE o portal da transparencia de Alagoas
# (dono: "nao escreve nada ao Estado") e manda para a entrada protegida do pente-fino.
# Dono 22/12: le dia a dia (orgao, empresa e tipo de despesa juntos) quando o Nosso Time ja recebe.
# Dono 22/12: enquanto o computador estiver ligado, ele fica rodando e revisando: le agora e depois a cada 2 horas.
# Ao ligar, pergunta ao Nosso Time qual foi a ultima leitura de cada parte e le so o que falta (meses que faltaram,
# mais o mes atual e o anterior, que ainda recebem pagamentos). Listas sem data (contratos, contratacoes diretas,
# usos de ata, restos a pagar, emendas, convenios, imoveis, mobiliario) sao lidas uma vez por dia.
# Dono 22/12 ("Faz assim"): a cada ciclo ele confere no Nosso Time se ha versao nova e se troca sozinho, so aceitando a
# versao assinada pelo Nosso Time (assinatura conferida com a chave publica abaixo; se nao bater, fica com a atual e anota).
# Nao mexe em nada do computador alem da pasta do robo. O registro fica em robo-portal-al.log, na mesma pasta.
param([switch]$AoLigar, [switch]$Ciclos, [switch]$UmCiclo)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$script = $MyInvocation.MyCommand.Path
$pasta = Split-Path -Parent $script
$log = Join-Path $pasta 'robo-portal-al.log'
function Anota($t) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $t" | Out-File -FilePath $log -Append -Encoding utf8 }
$INTERVALO_HORAS = 2
# pega a trava; trava largada por um robo que caiu tambem vale como pega
function Pega($m) { try { return $m.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { return $true } }

function Roda-Escondido($arg) {
  Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -PassThru -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', "`"$script`"", $arg)
}

# ---- laco de fundo: um so por computador; cada ciclo roda o arquivo de novo (pega a versao mais nova) ----
if ($Ciclos) {
  $laco = New-Object System.Threading.Mutex($false, 'Local\NossoTimePortalCiclos')
  if (-not (Pega $laco)) { exit 0 }
  Anota "ciclos ligados: le o portal a cada $INTERVALO_HORAS horas enquanto o computador estiver ligado"
  while ($true) {
    Start-Sleep -Seconds ($INTERVALO_HORAS * 3600)
    try { $p = Roda-Escondido '-UmCiclo'; $p.WaitForExit() } catch { Anota "ciclo nao abriu: $($_.Exception.Message)" }
  }
}

function Garante-Ciclos {
  $teste = New-Object System.Threading.Mutex($false, 'Local\NossoTimePortalCiclos')
  if (Pega $teste) { $teste.ReleaseMutex(); $teste.Dispose(); [void](Roda-Escondido '-Ciclos') } else { $teste.Dispose() }
}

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
# a entrada do Nosso Time ja aceita esta parte? (as partes novas entram no ar junto com as telas novas)
function Aceita($acao) {
  $json = (@{ inst = $inst; acao = $acao; teste = $true; mes = 'x'; parte = -1; nome = 'x'; linhas = @() } | ConvertTo-Json -Compress)
  try { [void](Invoke-RestMethod -Uri $entrada -Method Post -Headers $cab -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec 60); return $true }
  catch { $m = "$($_.ErrorDetails.Message)"; return -not ($m -match 'desconhecida' -or $m -match 'chave') }
}
function Pagina($url) {
  for ($k = 1; $k -le 3; $k++) {
    try { $r = Invoke-RestMethod -Uri $url -Method Get -TimeoutSec 180 -UserAgent 'Mozilla/5.0 (Nosso Time, computador do dono)'; Start-Sleep -Milliseconds 500; return $r }
    catch { if ($k -eq 3) { throw }; Start-Sleep -Seconds (15 * $k) }
  }
}
function Parte($nome, [scriptblock]$bloco) {
  try { & $bloco } catch { Anota "$nome falhou: $($_.Exception.Message)" }
}
# listas sem data: uma vez por dia (marca na pasta do robo)
function JaLeuHoje($nome) { $f = Join-Path $pasta "lido-$nome.txt"; (Test-Path $f) -and ((Get-Content $f -Raw).Trim() -eq (Get-Date -Format 'yyyy-MM-dd')) }
function MarcaHoje($nome) { Set-Content -Path (Join-Path $pasta "lido-$nome.txt") -Value (Get-Date -Format 'yyyy-MM-dd') -Encoding ascii }
function Periodo($mes) {
  $ini = [datetime]::ParseExact("$mes-01", 'yyyy-MM-dd', $null)
  $fim = $ini.AddMonths(1).AddDays(-1)
  if ($fim -gt (Get-Date)) { $fim = (Get-Date).Date }
  return @($ini.ToString('dd/MM/yyyy'), $fim.ToString('dd/MM/yyyy'))
}
function Avancada($mes, $campos) {
  $p = Periodo $mes
  $vis = ($campos | ForEach-Object { "visualizar=$_" }) -join '&'
  $linhas = New-Object System.Collections.ArrayList
  for ($off = 0; $off -lt 100000; $off += 500) {
    $r = Pagina "$portal/despesa/json-despesa-avancada-filtro/?data_registro_dti_=$($p[0])&data_registro_dtf_=$($p[1])&$vis&valor=pago&limit=500&offset=$off"
    foreach ($l in $r.rows) { [void]$linhas.Add($l) }
    if ($r.rows.Count -lt 500) { break }
  }
  return ,$linhas
}

$LIMITE = 65492.11   # limite da dispensa por valor (2026); "quase" = dia entre metade e o limite
function Num($v) { if ($v -is [double] -or $v -is [int] -or $v -is [decimal]) { return [double]$v }; $t = "$v" -replace '\.', '' -replace ',', '.'; $x = 0.0; if ([double]::TryParse($t, [Globalization.NumberStyles]::Any, [Globalization.CultureInfo]::InvariantCulture, [ref]$x)) { return $x }; return 0.0 }
function LerMesDiaADia($mes) {
  $ini = [datetime]::ParseExact("$mes-01", 'yyyy-MM-dd', $null)
  $fim = $ini.AddMonths(1).AddDays(-1); if ($fim -gt (Get-Date)) { $fim = (Get-Date).Date }
  $itens = @{}; $pagos = @{}; $nLinhas = 0
  for ($dia = $ini; $dia -le $fim; $dia = $dia.AddDays(1)) {
    $d = $dia.ToString('dd/MM/yyyy'); $doDia = @{}
    # corrida de fim de ano (dono 27/12): 22 a 31 de dezembro e 1o a 15 de janeiro
    $corrida = (($dia.Month -eq 12) -and ($dia.Day -ge 22)) -or (($dia.Month -eq 1) -and ($dia.Day -le 15))
    for ($off = 0; $off -lt 50000; $off += 500) {
      $r = Pagina "$portal/despesa/json-despesa-avancada-filtro/?data_registro_dti_=$d&data_registro_dtf_=$d&visualizar=orgao_descricao&visualizar=nome_favorecido&visualizar=descricao_natureza6&visualizar=descricao_natureza&valor=pago&limit=500&offset=$off"
      foreach ($l in $r.rows) {
        $v = Num $l.valor_pago; if ($v -eq 0) { continue }
        $o = "$($l.orgao_descricao)"; $c = "$($l.nome_favorecido)"; $nLinhas++
        $k = "$o`t$c`t$($l.descricao_natureza6)`t$($l.descricao_natureza)"
        if (-not $itens.ContainsKey($k)) { $itens[$k] = @(0.0, 0) }
        $itens[$k][0] += $v; $itens[$k][1] += 1
        $kp = "$o`t$c"; if (-not $doDia.ContainsKey($kp)) { $doDia[$kp] = 0.0 }; $doDia[$kp] += $v
      }
      if ($r.rows.Count -lt 500) { break }
    }
    foreach ($kp in $doDia.Keys) {
      $v = $doDia[$kp]
      if (-not $pagos.ContainsKey($kp)) { $pagos[$kp] = @(0.0, 0, 0.0, 0, 0.0) }
      $p = $pagos[$kp]; $p[0] += $v; $p[1] += 1; if ($v -gt $p[2]) { $p[2] = $v }; if ($v -ge $LIMITE / 2 -and $v -lt $LIMITE) { $p[3] += 1 }
      if ($corrida) { $p[4] += $v }
    }
  }
  if ($nLinhas -eq 0) { Anota "dia a dia $mes`: o portal ainda nao tem pagamentos deste mes"; return }
  $li = @($itens.Keys | ForEach-Object { $x = $_ -split "`t", 4; , @($x[0], $x[1], $x[2], $x[3], [math]::Round($itens[$_][0], 2), [int]$itens[$_][1]) })
  $lp = @($pagos.Keys | ForEach-Object { $x = $_ -split "`t", 2; $p = $pagos[$_]; , @($x[0], $x[1], [math]::Round($p[0], 2), [int]$p[1], [math]::Round($p[2], 2), [int]$p[3], [math]::Round($p[4], 2)) })
  $completo = ($ini.AddMonths(1).AddDays(60) -lt (Get-Date))
  $resp = Manda @{ inst = $inst; acao = 'itens'; mes = $mes; completo = $completo; itens = $li; pagos = $lp }
  Anota "dia a dia $mes`: $nLinhas linhas, $($resp.itens) combinacoes, $($resp.pagos) empresas por orgao, total $($resp.total)"
}

# ---- atualizacao sozinha, so com a assinatura do Nosso Time ----
$CHAVE_PUBLICA = '<RSAKeyValue><Modulus>uscDu+y36H0hKYc3SEqfbuPP3mPXwHOvnmQ6Ct5y5WEmPa/eIofieibvd+K1w+oUK8IjeipIQkCO7bMJ8IYw33b8G8rtIMxTUYwe9PEaEMKvdcceApUIWlpmppH4GodkxygdkTEJqLkPluKAITUP0NEnCvZ8U9sFTnXA8TBl8iciFADLNgnmOFYYl+zir2POCKYwtVHf3PJvbqP2o14DzCeIDbWZOcQLGB4i+PqPVIFo1/QXFoLbiHcG4nPr5OSzsM8C8bZ/p/gx+RBx0aT1Xkl8Cv4hFPnsNPbEBc2OUqhydjAlSTXvuo5nOzNSdkFe7eV8EbbQTn7ViBlCot8DZWugVwCc58ajm4Vtcx6QZmhdcq+LzpRdNRqG9QMr4jUAVZZ2QtixiTVDFxQfJSvuWKj+7/7oMH23eRkzhoS55haM/K7JJwmfU72bpYHOekyvQfoGTXchzxmdfArq7KMSz3tXkbBXLK+FtvRSCPCJZhh6QriU1B3aMp7cMvT2hPCR</Modulus><Exponent>AQAB</Exponent></RSAKeyValue>'
function Sha256Hex([byte[]]$b) { $h = [Security.Cryptography.SHA256]::Create(); try { return (($h.ComputeHash($b) | ForEach-Object { $_.ToString('x2') }) -join '') } finally { $h.Dispose() } }
function Atualiza {
  try {
    $atualBytes = [IO.File]::ReadAllBytes($script)
    $r = Manda @{ inst = $inst; acao = 'versao'; atual = (Sha256Hex $atualBytes) }
    if (-not $r -or -not $r.arquivo) { return }
    $novo = [Convert]::FromBase64String([string]$r.arquivo)
    $assin = [Convert]::FromBase64String([string]$r.assinatura)
    $rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider
    try { $rsa.FromXmlString($CHAVE_PUBLICA); $ok = $rsa.VerifyData($novo, 'SHA256', $assin) } finally { $rsa.Dispose() }
    if (-not $ok -or (Sha256Hex $novo) -ne [string]$r.versao) { Anota 'versao nova recusada: a assinatura do Nosso Time nao bateu; fica a atual'; return }
    $tmp = "$script.novo"
    [IO.File]::WriteAllBytes($tmp, $novo)
    Move-Item -LiteralPath $tmp -Destination $script -Force
    Anota "robo atualizado sozinho para a versao $(([string]$r.versao).Substring(0, 12)) (assinatura do Nosso Time conferida); vale a partir do proximo ciclo"
  } catch { if ("$($_.ErrorDetails.Message)" -notmatch 'desconhecida') { Anota "atualizacao: $($_.Exception.Message)" } }
}

# ---- um ciclo de leitura (um de cada vez) ----
function Ciclo {
  $trava = New-Object System.Threading.Mutex($false, 'Local\NossoTimePortalLeitura')
  if (-not (Pega $trava)) { Anota 'outra leitura ja esta rodando, esta espera o proximo ciclo'; return }
  try {
    Anota 'comecou'
    $t0 = Get-Date
    # 1) pagamentos: o Nosso Time diz quais meses faltam desde a ultima leitura (mais o atual e o anterior)
    # espera a internet (ao ligar o computador ela demora a subir): ate uns 10 minutos
    $meses = $null
    for ($k = 1; $k -le 10 -and $null -eq $meses; $k++) { try { $meses = (Manda @{ inst = $inst; acao = 'meses' }).meses } catch { if ($k -eq 10) { throw }; Start-Sleep -Seconds 30 } }
    Atualiza
    Anota "meses para ler: $($meses -join ', ')"
    $usaItens = Aceita 'itens'
    if ($usaItens) {
      # 1+2) dia a dia, com orgao, empresa e tipo de despesa juntos (dono 22/12: filtro forte). Uma leitura so serve
      # pagamentos, tipos de despesa, compra picada (dias perto do limite da dispensa) e fornecedor que nao combina.
      # Meses: os que o Nosso Time pediu e os que ainda nao tem a leitura dia a dia (na primeira vez, todos desde dez/2025).
      $est = Manda @{ inst = $inst; acao = 'estado' }
      $todos = @(); $m0 = [datetime]'2025-12-01'
      while ($m0 -le (Get-Date)) { $todos += $m0.ToString('yyyy-MM'); $m0 = $m0.AddMonths(1) }
      $lerItens = @($todos | Where-Object { ($meses -contains $_) -or -not ($est.itens.PSObject.Properties.Name -contains $_) } | Sort-Object -Descending)
      Anota "dia a dia para ler: $($lerItens -join ', ')"
      foreach ($mes in $lerItens) { Parte "dia a dia $mes" { LerMesDiaADia $mes } }
    } else {
      foreach ($mes in $meses) {
        Parte "pagamentos $mes" {
          $rows = Avancada $mes @('orgao_descricao', 'nome_favorecido')
          $linhas = @($rows | ForEach-Object { @{ nome_favorecido = $_.nome_favorecido; orgao_descricao = $_.orgao_descricao; valor_pago = $_.valor_pago } })
          $resp = Manda @{ inst = $inst; acao = 'pagos'; mes = $mes; linhas = $linhas }
          Anota "pagamentos $mes`: $($linhas.Count) linhas, $($resp.linhas) empresas por orgao, total $($resp.total)"
        }
      }
    }
    # 2) robo de filtro (versao sem dia a dia): os mesmos meses por orgao, elemento e subelemento de despesa
    if (-not $usaItens -and (Aceita 'tipos')) {
      foreach ($mes in $meses) {
        Parte "tipos $mes" {
          $rows = Avancada $mes @('orgao_descricao', 'descricao_natureza6', 'descricao_natureza')
          $linhas = @($rows | ForEach-Object { , @($_.orgao_descricao, $_.descricao_natureza6, $_.descricao_natureza, $_.valor_pago) })
          $resp = Manda @{ inst = $inst; acao = 'tipos'; mes = $mes; linhas = $linhas }
          Anota "tipos de despesa $mes`: $($resp.linhas) linhas"
        }
      }
    } elseif (-not $usaItens) { Anota 'tipos de despesa: o Nosso Time ainda nao recebe' }
    # 3) contratos: a lista inteira, 500 por vez, uma vez por dia
    if (-not (JaLeuHoje 'contratos')) {
      Parte 'contratos' {
        $parte = 0; $n = 0
        for ($off = 0; $off -lt 200000; $off += 500) {
          $r = Pagina "$portal/despesa/json-despesa-contratos/?limit=500&offset=$off"
          $ultima = ($r.rows.Count -lt 500)
          $resp = Manda @{ inst = $inst; acao = 'contratos'; parte = $parte; ultima = $ultima; linhas = @($r.rows) }
          $n += $resp.contratos; $parte++
          if ($ultima) { break }
        }
        Anota "contratos: $n em $parte partes"; MarcaHoje 'contratos'
      }
    }
    # 4) contratacoes diretas e usos de ata do ano passado e deste (o portal entrega 100 por vez), uma vez por dia
    foreach ($lista in @(@('diretas', 'licitacao/json-contratacoes-diretas'), @('atas', 'licitacao/json-utilizacoes-arp'))) {
      if ((JaLeuHoje $lista[0]) -or -not (Aceita $lista[0])) { continue }
      Parte $lista[0] {
        $parte = 0; $buf = New-Object System.Collections.ArrayList; $n = 0
        # o ano passado entre parenteses: sem eles o PowerShell le 'Year - (1, Year)' e falha (dono 22/12, diretas e atas)
        foreach ($ano in @(((Get-Date).Year - 1), (Get-Date).Year)) {
          for ($off = 0; $off -lt 30000; $off += 100) {
            $r = Pagina "$portal/$($lista[1])/?limit=100&offset=$off&ano=$ano"
            foreach ($l in $r.rows) { [void]$buf.Add($l) }
            if ($buf.Count -ge 1000) { [void](Manda @{ inst = $inst; acao = $lista[0]; parte = $parte; ultima = $false; linhas = @($buf) }); $n += $buf.Count; $parte++; $buf = New-Object System.Collections.ArrayList }
            if ($r.rows.Count -lt 100) { break }
          }
        }
        [void](Manda @{ inst = $inst; acao = $lista[0]; parte = $parte; ultima = $true; linhas = @($buf) }); $n += $buf.Count
        Anota "$($lista[0]): $n linhas"; MarcaHoje $lista[0]
      }
    }
    # 5) listas extras do Estado (dono: "Inclui tudo"), uma vez por dia
    if (Aceita 'lista') {
      $extras = @(
        @('restos_a_pagar', 'despesa/json-despesa-restos-a-pagar'), @('restos_pagos', 'despesa/json-despesa-restos-pagos'),
        @('emendas', 'despesa/json-emendas-parlamentares'), @('convenios', 'convenio/json-convenios-entidades'),
        @('imoveis', 'patrimonio/json-patrimonio-imobiliario'), @('mobiliario', 'patrimonio/json-patrimonio-mobiliario'))
      foreach ($e in $extras) {
        if (JaLeuHoje $e[0]) { continue }
        Parte $e[0] {
          $todas = New-Object System.Collections.ArrayList; $primeira = $null
          for ($off = 0; $off -lt 20000; $off += 100) {
            $r = Pagina "$portal/$($e[1])/?limit=100&offset=$off"
            if (-not $r.rows -or $r.rows.Count -eq 0) { break }
            $marca = ($r.rows[0] | ConvertTo-Json -Compress -Depth 3)
            if ($off -gt 0 -and $marca -eq $primeira) { break }   # o portal ignorou a pagina: ja leu tudo
            if ($off -eq 0) { $primeira = $marca }
            foreach ($l in $r.rows) { [void]$todas.Add($l) }
            if ($r.rows.Count -lt 100) { break }
          }
          $parte = 0
          for ($i = 0; $i -lt [math]::Max(1, $todas.Count); $i += 1000) {
            $pedaco = @($todas | Select-Object -Skip $i -First 1000)
            [void](Manda @{ inst = $inst; acao = 'lista'; nome = $e[0]; parte = $parte; ultima = ($i + 1000 -ge $todas.Count); linhas = $pedaco }); $parte++
          }
          Anota "$($e[0]): $($todas.Count) linhas"; MarcaHoje $e[0]
        }
      }
    } else { Anota 'listas extras: o Nosso Time ainda nao recebe (entram no ar com as telas novas)' }
    Set-Content -Path (Join-Path $pasta 'ultima-leitura.txt') -Value (Get-Date -Format 'yyyy-MM-dd HH:mm') -Encoding ascii
    Anota "terminou em $([math]::Round(((Get-Date) - $t0).TotalMinutes, 1)) min"
  } catch {
    Anota "falhou: $($_.Exception.Message)"
  } finally { $trava.ReleaseMutex() }
}

if ($UmCiclo) { Ciclo; exit 0 }
if ($AoLigar) { Start-Sleep -Seconds 90 }   # ao ligar o computador, espera a internet subir
Ciclo
Garante-Ciclos
