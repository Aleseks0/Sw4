# Směny pro Android

Tento projekt vznikl obnovou z dodaného souboru `Smeny-1.0.110.apk` (Android 8.0 a novější). Webové rozhraní, jeho logika, grafika a česká data pro OCR pocházejí z prostředků v APK. Java kód pro Android byl rekonstruován z DEX. Manifest a prostředky Androidu byly převedeny do editovatelného XML. Projekt pro Gradle byl vytvořen při obnově.

**Verze dodaného APK** je `1.0.110-full` (kód 86) s identifikátorem `cz.smeny.vyvoj`. Jeho SHA-256 je `d251f6ee331fafa2663ddd682d4e329744ff3eb16b7169ca22cc8976474bc7ed`.

## Sestavení

Nainstalujte JDK 17 a v Android SDK Manageru vyberte Android SDK Platform 35 a Android SDK Build-Tools 35.0.0. V Android Studiu otevřete adresář s tímto souborem. Při sestavení z terminálu nastavte proměnnou `ANDROID_HOME` na cestu k Android SDK. První sestavení stahuje Gradle a sestavovací nástroje.

Na Linuxu a macOS:

```sh
./gradlew :app:assembleDebug
```

Na Windows:

```bat
gradlew.bat :app:assembleDebug
```

Výsledný soubor je `app/build/outputs/apk/debug/app-debug.apk`. V telefonu se zobrazí jako **Směny 1.0.124**. Má vlastní identifikátor `cz.smeny.vyvoj.test3`, lokální ladicí podpis a vlastní úložiště. Můžete ho instalovat souběžně s původní aplikací i s předchozí vývojovou verzí 1.0.113. Chcete-li ve vývojové kopii pracovat se stávajícími záznamy, použijte export a import zálohy v aplikaci.

Pro distribuční sestavení spusťte `./gradlew :app:assembleRelease`. Výstup bude v `app/build/outputs/apk/release/`. Pro vydání nové aktualizace původní aplikace zvyšte `versionCode` v `app/build.gradle` a podepište APK původním distribučním klíčem. Tento klíč má k dispozici jeho držitel.

## Soubory

- `app/src/main/assets/index.html` a `src/` v témže adresáři obsahují webové rozhraní a logiku evidence směn.
- `app/src/main/java/cz/smeny/app/` obsahuje Android WebView, ověřování uživatele, soubory, připomínky, widget a zálohy.
- `app/src/main/res/` a `app/src/main/AndroidManifest.xml` definují vzhled a komponenty systému Android.
- `app/src/main/assets/THIRD_PARTY_NOTICES.md` a `app/src/main/assets/src/vendor/ocr/` obsahují informace o dodaných knihovnách a licencích.

Webové rozhraní lze otevřít také na počítači. Z kořene projektu spusťte následující příkaz a otevřete `http://127.0.0.1:8080/`. Nativní funkce jako systémové widgety a biometrické ověření vyžadují Android.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory app/src/main/assets
```

## Změny a kontroly

Ve verzi 1.0.123 můžete nastavit roční nárok na regeneraci také v části Pracovní režim a dovolená.

Ve verzi 1.0.122 mají soboty modré číslo, neděle růžové a české svátky zlatou hvězdičku. Název svátku najdete v kartě dne.

Ve verzi 1.0.121 lze v Menu → Volno a dostupnost → Dovolená a další volno uložit roční nárok na regeneraci v celých směnách zvlášť pro každý rok.

Ve verzi 1.0.120 se nad kalendářem i seznamem zobrazuje plnění fondu vybraného měsíce, rozdíl proti fondu a evidovaný přesčas.

Ve verzi 1.0.119 otevřete den se směnou a zvolte Přidat → Přesčas → Před směnou. Začátek se dopočítá podle počtu hodin. Přesčas je samostatný záznam bez automatické přestávky. Vlastní přestávku lze nastavit v dalších možnostech.

Ve verzi 1.0.118 je přesčas označen oranžově. D 8 a +3 znamená osm hodin směny a tři hodiny přesčasu. ŘD označuje dovolenou, NV náhradní volno a PVL lékaře. Potvrdit lze ukončenou směnu v otevřeném měsíci.

Ve verzi 1.0.117 se po výběru dne zobrazí karta směny. Opětovné klepnutí otevře podrobnosti. Ve Výplatě klepněte na měsíc pro odměny, průměry a výpočet.

Ve verzi 1.0.115 najdete měsíční odměny a průměry v detailu výpočtu. Celý seznam měsíců lze sbalit. Menu obsahuje vyhledávání a skupiny funkcí.

Ve verzi 1.0.114 je položka **Lékař během směny** také v nabídce **Přidat do plánu**. Obě vstupní místa používají stejný formulář a pravidla pro počet hodin.
 
Ve verzi 1.0.113 lze z nabídky dne upravit počet hodin u lékaře přímo v denní nebo noční směně.
 
Verze 1.0.112 používá novou ikonu se zeleným kalendářem.

Ve verzi 1.0.111 otevře výběr dne v kalendáři nabídku s akcí **Přidat lékaře**. Formulář má předvyplněné datum a typ „PVL · Lékař (placené volno)“.

V obnoveném zdroji je opravena příprava souborů pro první spuštění webové verze offline, úklid mezipaměti se týká pouze Směn a volba vymazání dat odstraňuje také historii. Java část má pojmenované třídy pro systémové funkce a sdílí obsluhu souborů mezi poskytovateli příloh a žádostí.

Regresní kontrolu webové části spusťte z kořene projektu v prostředí Pythonu s balíčkem Playwright a prohlížečem Chromium:

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/web_regressions.py
```

Při přípravě tohoto archivu prošla sestavení `assembleDebug` a `assembleRelease` a uvedená webová regresní kontrola. Android Lint dokončil `lintDebug` s nulou chyb. Zaznamenal dvě upozornění – zapnutý JavaScript ve WebView, na kterém běží rozhraní aplikace, a možné dvojí vykreslování pozadí v rozvržení widgetu. V rekonstruované části je zachováno všech 19 metod, kterými webové rozhraní komunikuje s Androidem.

## Změny po verzi 1.0.124

- WebView povolí jen navigaci na vlastní assety aplikace (a `blob:` URL z téže origin). Jiná adresa se nenačte, protože stránka má přístup k nativním mostům.
- Cloudová záloha a přenos mezi zařízeními vynechávají podklad automatické zálohy, data WebView a nastavení zámku (`full_backup_rules.xml`, `data_extraction_rules.xml`).
- Assety se nevydávají s hlavičkou `Access-Control-Allow-Origin: *`. CSP navíc obsahuje `frame-ancestors 'none'` a `form-action 'none'`.
- `exportFileBase64` zvládne neplatná data bez pádu aplikace a oznámí neúspěch.
- Automatická záloha při selhání opakuje pokus po 1, 2, 4, 8 a 16 hodinách, poté denně. Pokud poslední úspěšná záloha stárne přes 3 dny, zobrazí se upozornění.

## Šifrovaná záloha

V Menu → Záloha a obnova přibyla volba **Exportovat šifrovaně**. Záloha se zašifruje v zařízení heslem o nejméně 8 znacích (PBKDF2-SHA-256, 600 000 iterací, AES-256-GCM; hlavička je součástí autentizace). Soubor `smeny-zaloha-….enc.json` je JSON s formátem `cz.smeny.backup.encrypted`. Heslo se nikde neukládá a nelze ho obnovit. Při **Obnovit zálohu** aplikace šifrovaný soubor pozná sama a vyžádá heslo; špatné heslo nebo poškozený soubor nic nezmění. Starší nešifrované zálohy se obnovují jako dřív. Automatické zálohy do vybrané složky zůstávají nešifrované, protože aplikace heslo neuchovává.

## Nový telefon

Cloudová záloha Androidu evidenci záměrně nepřenáší. První krok úvodního průvodce proto nabízí **Obnovit ze zálohy**: vybere se soubor .json (i šifrovaný) z Disku nebo ze složky automatických záloh, a po potvrzení se průvodce ukončí. Složku pro automatické zálohy je po přechodu nutné vybrat znovu.

## Kontrola podezřelých záznamů

Menu → Přehledy → Kontrola měsíce nově upozorní na záznamy, které vypadají jako překlep nebo odporují běžným pravidlům. Doplňuje stávající kontrolu odpočinku (11 h denně, 35 h týdně, překryvy směn). U každého upozornění je tlačítko **Zobrazit**, které zavře dialog, přepne na kalendář a otevře příslušný den. Kontrolu najdete také v Menu → Kontrola měsíce, odhad výplaty v Menu → Příští výplata a přehled roku v Menu → Roční souhrn. Odkaz je i v dialogu Uzavřít měsíc a v Plánovači (Kontrola před uzavřením). Jde jen o upozornění, žádná kontrola nemění výplatu. Logika je v `plausibility.js`, hranice jsou pojmenované konstanty `LIMITS`.

- stejný záznam zadaný dvakrát (lékař je výjimka, návštěv může být víc),
- směna delší než 12 placených hodin včetně přesčasu,
- směna přes 6 hodin bez přestávky aspoň 30 minut (samostatný přesčas se přestávce vyhýbá záměrně),
- dovolená a lékař uvnitř směny přesahují hodiny směny,
- týden s více než 60 odpracovanými hodinami (náhrady za dovolenou a lékaře se nepočítají),
- datum s rokem před 2000 nebo více než rok dopředu. Tato kontrola platí napříč měsíci, protože takový měsíc nikdo neotevře.

Průměrných 48 hodin týdně se záměrně nekontroluje. Posuzuje se za delší období a krátké okno by upozorňovalo i na zcela běžné rozpisy.

## Statistiky

Menu → **Statistiky** ukazuje vybraný rok: sloupcový graf odhadu čistého příjmu po měsících (čárkovaně průměr), graf přesčasů, podíl nočních, víkendových a přesčasových hodin a všechny hodnoty v tabulce. Do součtů a průměru vstupují jen měsíce se záznamy, měsíc bez evidence se nepočítá jako nulový. Podíly nočních a víkendových hodin jsou vztažené k odpracovaným hodinám a mohou se překrývat. Grafy jsou obyčejné SVG bez knihovny (`statistics-ui.js`), barvy jsou ověřené pro světlý i tmavý režim, každý prvek má textový popis a tabulku. Výpočty jsou v `statistics.js`.

## Porovnání s výplatní páskou

V detailu výplaty (Porovnat s výplatní páskou) je nad seznamem položek shrnutí, například „Čistý plat na pásce je o 400 Kč nižší než výpočet. Největší rozdíly: víkendy (−600 Kč)“. Položky jsou seřazené podle velikosti rozdílu a u každé je tip, kde příčinu hledat. Rozdíl do 1 Kč (u hodin do 0,05 h) se bere jako zaokrouhlení. Když se liší hrubá mzda, jsou rozdíly v pojištění, dani a čisté mzdě označené jako následek, ne jako samostatná chyba. Logika je v `payslip-diff.js`.

## Upozornění na nenaplánované volno

V posledních 92 dnech roku Kontrola měsíce (jen v aktuálním měsíci) upozorní na dovolenou a regeneraci, které nejsou naplánované, s čísly nároku, vyčerpání a plánu. Zda lze nevyčerpané volno převést do dalšího roku, záleží na zaměstnavateli, proto text vyzývá k ověření a nic netvrdí. Pravidlo je v `leave-alerts.js`.

## Jednotkové testy

Logika výpočtů se testuje bez prohlížeče, jen v Node.js 20 nebo novějším:

```sh
node --test tests/*.test.mjs
```

`tests/calculations.test.mjs` pokrývá zaokrouhlování, svátky a měsíční fond, hodiny směn (ruční konec, samostatný přesčas, lékař), příplatky za víkend, noc a svátek, přechod noční směny přes konec měsíce a přes změnu času, výpočet hrubé a čisté mzdy (daň, pojištění, děti, invalidita, příspěvky), tarify, kontrolu odpočinku, automatické cykly a zůstatky volna. Očekávané hodnoty jsou odvozené ručně a vysvětlené v komentářích. Testy si samy nastaví časové pásmo `Europe/Prague`, takže vycházejí stejně na každém počítači. `payslip.test.mjs` ověřuje čtení výplatních pásek a `backup-crypto.test.mjs` šifrování záloh. `assets.test.mjs` hlídá, aby seznam souborů v `sw.js` obsahoval každý soubor aplikace i každý import (jinak by první spuštění bez internetu selhalo) a aby verze v README odpovídala `build.gradle`. `html-safety.test.mjs` selže, když někdo vloží do `innerHTML` nový interpolovaný výraz bez kontroly, a hlídá i `eval`, `document.write` a inline obsluhu událostí.

## Průběžná kontrola (CI)

Workflow `.github/workflows/ci.yml` při každém pushi a pull requestu spustí jednotkové testy (`node --test tests/*.test.mjs`), webový regresní test v Chromiu, `assembleDebug` a `lintDebug` (APK a report lintu se uloží jako artefakty). Stahování Android SDK a závislostí se při síťové chybě (HTTP 429 a 5xx, časový limit, reset spojení, DNS) zopakuje až třikrát s rostoucí pauzou. Jiná chyba, třeba v kódu nebo lintu, selže hned (`.github/scripts/retry.sh`). U pull requestu navíc kontroluje, že změna assetů zvýšila verzi cache v `sw.js`.
