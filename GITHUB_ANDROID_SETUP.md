# FITTRACK AI — GitHub Actions & Assinatura Permanente do APK

Este repositório já está pronto para gerar automaticamente o APK Android via **GitHub Actions** com **assinatura fixa via Secrets**, para que você possa **instalar atualizações por cima do app existente sem precisar desinstalar** e sem perder seus treinos salvos offline!

## 1. Gerar sua chave de assinatura uma única vez (no computador)

No terminal (Linux/macOS ou Git Bash no Windows), rode:

```bash
keytool -genkeypair -v \
  -keystore fittrack-release.keystore \
  -alias fittrack \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Anote a senha do keystore e a senha do alias (pode ser a mesma). **Guarde o arquivo `fittrack-release.keystore` em local seguro e nunca envie ele para o GitHub.**

Depois converta o arquivo para Base64:

- **Linux / macOS:**
  ```bash
  base64 -w 0 fittrack-release.keystore
  ```
- **Windows (PowerShell):**
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("fittrack-release.keystore")) | Set-Clipboard
  ```

## 2. Configurar os 4 Secrets no GitHub

No seu repositório do GitHub, acesse:
**Settings → Secrets and variables → Actions → New repository secret**

Crie exatamente estes 4 secrets:

| Nome do Secret | Valor |
| --- | --- |
| `KEYSTORE_BASE64` | Conteúdo Base64 do `fittrack-release.keystore` |
| `KEYSTORE_PASSWORD` | Senha do keystore definida no passo 1 |
| `KEY_ALIAS` | `fittrack` (ou o alias que você escolheu) |
| `KEY_PASSWORD` | Senha da chave/alias definida no passo 1 |

## 3. Como funciona a atualização sem desinstalar

- O `appId` é sempre fixo: `br.com.fittrack.ai` (`capacitor.config.json`).
- A assinatura usa sempre os mesmos 4 Secrets.
- O `versionCode` aumenta automaticamente a cada execução (`github.run_number`).
- O APK sai pronto na aba **Actions → última execução → Artifacts** (ou em **Releases** ao enviar uma tag como `v1.0.1`).

## 4. Importante sobre a IA (Gemini) no APK

Como o APK empacota a interface estática (`dist/`) para funcionar **100% offline na academia**, os recursos de IA (`/api/ai/*`) precisam que o servidor Node (`server.ts`) esteja hospedado online com `GEMINI_API_KEY` configurada (por exemplo, no próprio Cloud Run / Render / Railway). Sem internet, você continua vendo e registrando treinos normalmente no aparelho.
