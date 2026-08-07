# Mobile — Deu Negócio (Capacitor)

Mesmo padrão do **Carioca Barbershop**: app web empacotado com Capacitor para Android (e depois iOS).

## Gerar APK (Android)

No PowerShell:

```bash
cd "F:\Meus documentos\Ade\Nova pasta\Deu Negocio\mobile"
npm install
npx cap add android
npm run apk:desktop
```

Isso gera o APK e copia para a Área de Trabalho como **DeuNegocio.apk**.

Instale no celular (permitir fontes desconhecidas se for o APK debug).

## Atualizar o app depois de mudanças

```bash
npm run apk:desktop
```

## Play Store

O APK debug serve para testar. Para a Play Store você precisa de:

1. Conta Google Play Console
2. Keystore de assinatura (release)
3. Bundle AAB: `cd android && gradlew.bat bundleRelease`
4. Ícone, screenshots, política de privacidade

## App Store (Apple)

No Windows **não dá** para gerar IPA. Precisa de Mac + Xcode:

```bash
npx cap add ios
npx cap sync ios
npx cap open ios
```

Depois publique pelo Xcode / App Store Connect.

## Observação

O preview do PC continua no atalho **Deu Negocio App (Celular)** (NW.js).  
O APK é a versão instalável no Android.
