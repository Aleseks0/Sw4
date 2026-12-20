"""Run with Python 3 and Playwright. Uses only a temporary browser profile."""

from contextlib import contextmanager
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright


ASSETS = Path(__file__).resolve().parents[1] / "app/src/main/assets"


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


@contextmanager
def asset_server():
    handler = partial(QuietHandler, directory=ASSETS)
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


def check_encrypted_backup(page, tmp):
    password = "tajné heslo 2026"
    page.locator("#exportEncryptedBackup").click()
    page.locator("#encryptBackupPassword").fill(password)
    page.locator("#encryptBackupRepeat").fill("jine heslo 2026")
    page.locator("#confirmEncryptBackup").click()
    assert "neshodují" in page.locator("#encryptBackupError").inner_text()
    page.locator("#encryptBackupRepeat").fill(password)
    with page.expect_download() as download:
        page.locator("#confirmEncryptBackup").click()
    path = Path(tmp) / "zaloha.enc.json"
    download.value.save_as(path)
    text = path.read_text(encoding="utf-8")
    assert "cz.smeny.backup.encrypted" in text and "Testovací směna" not in text
    assert not page.locator("#encryptBackupDialog").is_visible()

    page.locator("#importBackup").set_input_files(path)
    page.locator("#decryptBackupPassword").fill("spatne heslo 2026")
    page.locator("#confirmDecryptBackup").click()
    page.wait_for_function("document.querySelector('#decryptBackupError').textContent.includes('Heslo nesouhlasí')")
    assert page.locator("#decryptBackupDialog").is_visible()
    page.locator("#decryptBackupPassword").fill(password)
    page.locator("#confirmDecryptBackup").click()
    page.locator("#restoreBackupDialog").wait_for(state="visible")
    assert "1 směn" in page.locator("#restoreBackupSummary").inner_text()
    page.locator("#confirmRestoreBackup").click()
    assert page.evaluate("JSON.parse(localStorage['smeny-v2']).shifts[0].note") == "Testovací směna"


def check_checklist_link(page):
    """A suspicious entry in the month check links to its day."""
    if page.locator("#skipQuickGuide").is_visible():
        page.locator("#skipQuickGuide").click()
    page.locator('[data-view="calendar"]:visible').first.click()
    page.locator("#calendarActions summary").click()
    page.locator("#monthLock").click()
    line = page.locator("#monthLockChecklist p", has_text="13 h")
    line.wait_for()
    line.get_by_role("button", name="Zobrazit").click()
    page.locator("#dayDialog").wait_for(state="visible")
    assert not page.locator("#monthLockDialog").is_visible()
    assert "12. ledna" in page.locator("#dayTitle").inner_text()
    assert page.locator("#dayShifts .day-shift").count() == 1
    page.locator("#closeDay").click()

    # The same check is also reachable from Menu -> Kontrola mesice.
    page.locator('[data-view="menu"]:visible').last.click()
    page.locator("#menuPanel input[type=search]").fill("kontrola měsíce")
    page.get_by_role("button", name="Kontrola měsíce").click()
    assert "Kontrola měsíce" in page.locator("#assistantTitle").inner_text()
    line = page.locator("#assistantContent li", has_text="13 h")
    line.wait_for()
    line.get_by_role("button", name="Zobrazit").click()
    page.locator("#dayDialog").wait_for(state="visible")
    assert not page.locator("#assistantDialog").is_visible()
    assert "12. ledna" in page.locator("#dayTitle").inner_text()
    page.locator("#closeDay").click()
    check_overview_tools(page)
    check_statistics(page)
    check_payslip_analysis(page)


def check_overview_tools(page):
    """Every overview section has a menu entry and renders something."""
    for entry, title in [("Příští výplata", "Příští výplata"), ("Roční souhrn", "Roční souhrn")]:
        page.locator('[data-view="menu"]:visible').last.click()
        page.locator("#menuPanel input[type=search]").fill(entry.lower())
        page.get_by_role("button", name=entry).click()
        assert title in page.locator("#assistantTitle").inner_text()
        page.wait_for_function("document.querySelector('#assistantContent').children.length > 0")
        assert page.locator("#assistantContent").inner_text().strip()
        page.locator("#closeAssistant").click()


def check_statistics(page, screenshot=None):
    page.locator('[data-view="menu"]:visible').last.click()
    page.locator("#menuPanel input[type=search]").fill("statistiky")
    page.get_by_role("button", name="Statistiky").click()
    assert "Statistiky" in page.locator("#assistantTitle").inner_text()
    page.locator("#assistantContent svg.stats-svg").first.wait_for()
    assert page.locator("#assistantContent svg.stats-svg").count() == 2
    assert page.locator("#assistantContent .stats-bar").count() >= 2
    assert "2026" in page.locator("#assistantContent .stats-summary").inner_text()
    page.locator("#assistantContent .stats-table summary").click()
    assert "Leden" in page.locator("#assistantContent .stats-table").inner_text()
    if screenshot:
        page.locator("#assistantDialog").screenshot(path=screenshot)
    page.locator("#closeAssistant").click()


def check_payslip_analysis(page):
    page.locator('[data-view="salary"]:visible').first.click()
    page.locator("#salaryPanel button:visible", has_text="Leden").first.click()
    comparison = page.locator(".payslip-comparison:visible").first
    comparison.locator("> summary").click()
    comparison.locator("summary", has_text="Ručně zadat").click()
    comparison.locator('input[name="gross"]').fill("1000")
    headline = comparison.locator(".payslip-headline")
    headline.wait_for()
    assert "rozdíl" in comparison.locator(".payslip-difference").first.inner_text()
    assert headline.inner_text().strip()
    page.locator('[data-view="calendar"]:visible').first.click()


def check_restore_from_setup(page, tmp):
    """A fresh install offers to restore a backup before any profile is filled in."""
    backup = Path(tmp) / "nova-zaloha.json"
    backup.write_text(
        '{"format":"cz.smeny.backup","exportedAt":"2026-01-10T10:00:00.000Z",'
        '"shifts":[{"id":"a1","date":"2026-01-05","type":"daily","note":"Z jiného telefonu"},{"id":"a2","date":"2026-01-12","type":"daily","length":13,"note":"Příliš dlouhá"}],'
        '"settings":{}}',
        encoding="utf-8",
    )
    assert page.locator("#setupDialog").is_visible()
    assert page.locator("#setupRestoreBackup").is_visible()
    page.locator("#importBackup").set_input_files(backup)
    page.locator("#restoreBackupDialog").wait_for(state="visible")
    assert "2 směn" in page.locator("#restoreBackupSummary").inner_text()
    page.locator("#confirmRestoreBackup").click()
    page.wait_for_function("!document.querySelector('#setupDialog').open")
    check_checklist_link(page)
    state = page.evaluate("JSON.parse(localStorage['smeny-v2'])")
    assert state["shifts"][0]["note"] == "Z jiného telefonu" and state["onboardingCompleted"]
    page.reload()
    assert not page.locator("#setupDialog").is_visible()


def check_full_erasure(page, tmp):
    page.locator("#skipSetup").click()
    page.locator("#skipQuickGuide").click()
    page.locator("#overviewShiftDetail").click()
    page.locator("#shiftDialog textarea[name=note]").fill("Testovací směna")
    page.locator("#saveShift").click()
    assert page.evaluate("JSON.parse(localStorage['smeny-v2']).shifts[0].note") == "Testovací směna"

    page.locator('[data-view="menu"]:visible').last.click()
    page.locator("#menuPanel input[type=search]").fill("zálohy")
    page.get_by_role("button", name="Zálohy a obnova").click()
    check_encrypted_backup(page, tmp)
    page.locator("#openDeleteData").click()
    page.locator('input[name="deleteMode"][value="all"]').check()
    page.locator("#reviewDeleteData").click()
    page.locator("#confirmDeleteData").click()

    assert page.evaluate("JSON.parse(localStorage['smeny-v2']).shifts") == []
    history = page.evaluate("JSON.parse(localStorage['smeny-history-v1'])")
    assert history == {"past": [], "future": []}


def check_calendar_doctor(page):
    page.locator('[data-view="calendar"]:visible').first.click()
    day = page.locator(".day:not(.outside)").first
    date = day.get_attribute("data-date")
    day.locator(".day-number").click()
    if not page.locator("#dayDialog").is_visible(): page.locator("#chosen h3 button").click()
    assert page.locator("#dayShifts .day-shift").count() == 0
    page.locator("#dayQuickAdd").click()
    page.get_by_role("button", name="Lékař během směny").click()
    form = page.locator("#shiftForm")
    hours = form.locator("[name=doctorHours]")
    assert form.locator("[name=type]").input_value() == "daily"
    assert form.locator("[name=date]").input_value() == date
    assert hours.evaluate("(input) => document.activeElement === input") and hours.is_visible()
    hours.fill("12")
    assert not hours.evaluate("(input) => input.checkValidity()")
    hours.fill("2.5")
    form.locator("[name=note]").fill("Část denní směny u lékaře")
    page.locator("#saveShift").click()
    day.locator(".day-number").click()
    assert page.locator("#dayShifts .day-shift").count() == 1
    page.locator("#dayQuickAdd").click()
    page.get_by_role("button", name="Lékař během směny").click()
    assert hours.input_value() == "2.5"
    assert form.locator("[name=note]").input_value() == "Část denní směny u lékaře"
    hours.fill("3.25")
    page.locator("#saveShift").click()
    shifts = page.evaluate("JSON.parse(localStorage['smeny-v2']).shifts")
    assert len(shifts) == 1
    assert shifts[0]["date"] == date and shifts[0]["type"] == "daily"
    assert shifts[0]["doctorHours"] == 3.25 and shifts[0]["length"] == 8
    assert page.evaluate("""async () => {
        const { parseBackup } = await import('/src/backup.js');
        const { paidLeaveHours, calculate } = await import('/src/model.js');
        const { scheduleICS, drawSchedule, canvasPDF } = await import('/src/schedule-export.js');
        const state = parseBackup(localStorage['smeny-v2']);
        const [shift] = state.shifts;
        const canvas = drawSchedule(state.shifts, shift.date.slice(0, 7));
        const pdf = new TextDecoder().decode(canvasPDF(canvas).slice(0, 5));
        return paidLeaveHours(shift).doctor === 3.25 && calculate(state.shifts, state.settings, shift.date.slice(0, 7)).worked === 4.75 &&
            scheduleICS(state.shifts).includes('BEGIN:VEVENT') &&
            canvas.toDataURL('image/png').startsWith('data:image/png;base64,') &&
            pdf === '%PDF-';
    }""")
    day.locator(".day-number").click()
    page.locator("#closeDay").click()
    page.locator(".day:not(.outside) .day-number").nth(1).click()
    if not page.locator("#dayDialog").is_visible(): page.locator("#chosen h3 button").click()
    page.locator("#dayQuickAdd").click()
    page.locator("#quickAddShift").click()
    assert page.locator("#shiftForm [name=type]").input_value() != "doctor"
    page.locator('#shiftDialog button[value="cancel"]:visible').first.click()


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=which("chromium"))
        context = browser.new_context(viewport={"width": 412, "height": 850})
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        with asset_server() as url:
            # An unrelated cache may share the origin with this app.
            page.goto(url + "/manifest.webmanifest")
            page.evaluate("() => caches.open('another-app').then(() => true)")
            page.goto(url)
            page.evaluate("() => navigator.serviceWorker.ready.then(() => true)")
            page.wait_for_function("!!navigator.serviceWorker.controller")
            assert "another-app" in page.evaluate("caches.keys()")
            with tempfile.TemporaryDirectory() as tmp:
                fresh = browser.new_context(viewport={"width": 412, "height": 850}).new_page()
                fresh.on("pageerror", lambda error: errors.append(str(error)))
                fresh.goto(url)
                check_restore_from_setup(fresh, tmp)
                fresh.context.close()
                check_full_erasure(page, tmp)
            check_calendar_doctor(page)
            page.locator('[data-view="overview"]:visible').first.click()
            context.new_cdp_session(page).send("Network.clearBrowserCache")

        # The server has stopped. The app must restart using only its own cache.
        page.reload(wait_until="networkidle")
        assert page.locator("#overviewPeriod").inner_text().strip()
        assert not errors, errors
        browser.close()
    print("OK: encrypted backup, full erasure, doctor entry, isolated caches and offline restart")


if __name__ == "__main__":
    main()
