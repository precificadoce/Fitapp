# meushape — GitHub Actions, Login Google Nativo e IA no APK

Este repositório está configurado para gerar o APK Android do **meushape** (`br.com.fittrack.ai`, mantido fixo para atualizar sem desinstalar) via **GitHub Actions** com:
1. **Assinatura permanente** (atualizações por cima sem desinstalar).
2. **Login Google nativo** via `@capacitor-firebase/authentication`.
3. **IA (Gemini) funcionando dentro do APK** conectada com segurança ao seu servidor online (sem expor a chave no aplicativo).

---

## 1. Secrets de assinatura (obrigatório para atualizar sem desinstalar)

No repositório do GitHub: **Settings → Secrets and variables → Actions → New repository secret**:

| Nome do Secret | Valor |
| --- | --- |
| `KEYSTORE_BASE64` | Conteúdo Base64 do seu `fittrack-release.keystore` |
| `KEYSTORE_PASSWORD` | Senha do keystore |
| `KEY_ALIAS` | Alias da chave (ex: `fittrack`) |
| `KEY_PASSWORD` | Senha do alias |

> Ao rodar o workflow no GitHub Actions, o passo **Configure permanent Release signing** imprime automaticamente o **SHA-1** e o **SHA-256** da sua chave no log.

---

## 2. Ativar Login Google nativo dentro do APK

1. Abra o **Firebase Console** no projeto do app (`tuned-entropy-hskhn`).
2. Vá em **Configurações do projeto → Seus apps → Adicionar app → Android**.
3. Use o nome do pacote exatamente igual: **`br.com.fittrack.ai`**.
4. Cole o **SHA-1** e o **SHA-256** (impressos no log do GitHub Actions ou via `keytool -list -v -keystore fittrack-release.keystore`).
5. Em **Authentication → Sign-in method**, confirme que **Google** está ativado.
6. Baixe o arquivo **`google-services.json`**.
7. Converta para Base64:
   - **Linux / macOS:** `base64 -w 0 google-services.json`
   - **Windows (PowerShell):** `[Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json")) | Set-Clipboard`
8. No GitHub, crie o Secret:
   - Nome: **`GOOGLE_SERVICES_JSON_BASE64`**
   - Valor: conteúdo Base64 do `google-services.json`
9. Rode o workflow novamente (ou faça um push) para gerar o APK com login Google nativo!

---

## 3. Ativar a IA (Gemini) dentro do APK

A chave `GEMINI_API_KEY` fica **sempre protegida no servidor** (`server.ts`), nunca dentro do APK.

1. Publique o backend do meushape em um endereço HTTPS público (ex: Cloud Run, Render, Railway ou a URL publicada do app).
2. No servidor, garanta que `GEMINI_API_KEY` esteja configurada nas variáveis de ambiente.
3. Você pode configurar a URL de **duas formas**:
   - **Automático no build:** no GitHub, em **Settings → Secrets and variables → Actions → Variables**, crie `API_BASE_URL` com a URL HTTPS (ex: `https://seu-meushape.run.app`).
   - **Direto no celular:** dentro do app, abra **Perfil → Servidor de IA (APK)**, cole a URL HTTPS e toque em **Salvar e testar conexão com IA**.

Sem internet, o app continua abrindo treinos e registrando séries offline normalmente.
