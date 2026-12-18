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
- Automatické sledování stavů přes agregátor 17TRACK (uživatel zadá vlastní API klíč, klíč je šifrovaný). Kontrola zhruba každou hodinu, oznámení při změně, časová osa události v detailu.

## Co zatím neumí

- **Ověřené napojení na 17TRACK.** Formát požadavků a odpovědí je napsaný podle dokumentace z paměti a testovaný jen na vzorových datech. Před nasazením ho vyzkoušejte se skutečným klíčem. Přímá API Zásilkovny a PPL jsou určená odesílatelům a koncový uživatel k nim klíč nezíská.
- Čtení e-mailu přes IMAP a Gmail API.
- Widget a push oznámení ze serveru.

## Struktura

- `core/parser`: čistý Kotlin bez Androidu, rozpoznání dopravce, čísla, PIN a stavu. Má jednotkové testy.
- `core/tracking`: rozhraní `TrackingProvider` a implementace pro 17TRACK. Má jednotkové testy.
- `app`: Jetpack Compose, Room, WorkManager, BiometricPrompt, Notification Listener.

## Sestavení

Potřebuje JDK 17+ a Android SDK (platforma 35).

```
echo "sdk.dir=/cesta/k/android-sdk" > local.properties
./gradlew :core:parser:test :core:tracking:test
./gradlew :app:assembleDebug
```

APK vznikne v `app/build/outputs/apk/debug/`.

## Poznámky k soukromí a Google Play

- Text zpráv se neukládá. Zůstane jen číslo zásilky, dopravce, stav a zašifrovaný PIN.
- Před zapnutím čtení oznámení aplikace zobrazí vysvětlení, k čemu přístup slouží.
- Oprávnění `READ_SMS` se záměrně nepoužívá, Google Play ho povoluje jen výchozím SMS aplikacím.
- Loga dopravců jsou ochranné známky jejich vlastníků. Před zveřejněním aplikace ověřte podmínky jejich použití.
