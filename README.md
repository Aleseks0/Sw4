# Balíkomat Plus

Android aplikace pro sledování balíků od různých dopravců. Číslo zásilky a PIN k výdejnímu boxu si najde sama v SMS a e-mailech.

## Co umí

- Přehled zásilek s logem dopravce (Zásilkovna, PPL, DPD, GLS, Česká pošta, Balíkovna, UPS, DHL, FedEx) a filtry podle stavu.
- Rozpoznání čísel zásilek a PIN kódů z textu zpráv. Pravidla jsou v modulu `core/parser`.
- Zdroje zpráv: oznámení o SMS a e-mailech (Notification Listener), sdílení textu do aplikace, vložení ze schránky, ruční přidání.
- Nejisté nálezy čekají na potvrzení v záložce Schránka.
- PIN kódy jsou šifrované klíčem z Android Keystore, zobrazí se až po otisku nebo zámku displeje a obrazovky s kódy blokují snímky displeje.
- Denně se smažou PIN kódy doručených nebo dlouho neaktuálních zásilek.
- Odkaz na sledování přímo na webu dopravce.

## Co zatím neumí

- **Automatické zjišťování stavu.** Nejsou zapojená žádná API dopravců ani agregátor. Stav se doplňuje jen ze zpráv, které dopravce pošle, a je možné ho změnit ručně. Průběh zobrazí web dopravce.
- Čtení e-mailu přes IMAP a Gmail API.
- Widget a push oznámení ze serveru.

## Struktura

- `core/parser`: čistý Kotlin bez Androidu, rozpoznání dopravce, čísla, PIN a stavu. Má jednotkové testy.
- `app`: Jetpack Compose, Room, WorkManager, BiometricPrompt, Notification Listener.

## Sestavení

Potřebuje JDK 17+ a Android SDK (platforma 35).

```
echo "sdk.dir=/cesta/k/android-sdk" > local.properties
./gradlew :core:parser:test
./gradlew :app:assembleDebug
```

APK vznikne v `app/build/outputs/apk/debug/`.

## Poznámky k soukromí a Google Play

- Text zpráv se neukládá. Zůstane jen číslo zásilky, dopravce, stav a zašifrovaný PIN.
- Před zapnutím čtení oznámení aplikace zobrazí vysvětlení, k čemu přístup slouží.
- Oprávnění `READ_SMS` se záměrně nepoužívá, Google Play ho povoluje jen výchozím SMS aplikacím.
- Loga dopravců jsou ochranné známky jejich vlastníků. Před zveřejněním aplikace ověřte podmínky jejich použití.
