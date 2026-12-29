"""Keyboard, enlarged text and validation. Serve the repository at localhost:8766."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(os.getenv("EGE_URL", "http://localhost:8766/"))
    ev, key = page.evaluate, page.keyboard.press
    page.click("#navCalc")
    heads = page.locator("button.section-head")
    for i in range(2):
        head = heads.nth(i)
        head.focus()
        key("Space")
        assert head.get_attribute("aria-expanded") == "true"
        assert head.evaluate("el=>getComputedStyle(el).outlineStyle !== 'none'")
        if i == 0:
            page.focus("#idRange")
            key("ArrowRight")
            assert ev("idRange.value === '1'")
        else:
            page.focus("#scaleSubjInput")
            key("ArrowDown")
            assert ev("scaleSubjDropdown.contains(document.activeElement)")
            key("Enter")
            assert ev("scaleSubjDropdown.classList.contains('hidden')")
        head.press("Enter")
        assert head.get_attribute("aria-expanded") == "false"

    share = page.locator("#screenCalc .heading button")
    share.press("Enter")
    assert ev("shareModal.open && shareModal.contains(document.activeElement)")
    key("Escape")
    assert not ev("shareModal.open")
    assert share.evaluate("el=>el===document.activeElement")
    page.click("#navUnis")
    page.wait_for_function("citiesList.length && cityCache.kazan")
    page.click('#cityOptions summary')
    page.fill("#cityInput", "Москва")
    key("ArrowDown")
    assert ev("cityDropdown.contains(document.activeElement)")
    key("Escape")
    assert ev("document.activeElement===cityInput && cityDropdown.classList.contains('hidden')")
    page.fill("#cityInput", "")
    page.locator("#btnToggleAdd").press("Enter")
    assert ev("document.activeElement===customUniName")
    page.fill("#customUniName", "Тестовый вуз")
    page.fill("#customProgName", "Тестовое направление")
    for bad in ["", "-1", "3.5", "511"]:
        page.fill("#customBudget", bad)
        key("Enter")
        assert ev("!addUniForm.hidden && !addUniForm.checkValidity() && !state.customUnis.length")
    page.fill("#customBudget", "220")
    page.fill("#customPrice", "170000")
    key("Enter")
    assert ev("""addUniForm.hidden && !customUniName.value && state.customUnis.length===1
        && state.customUnis[0].b===220 && state.customUnis[0].tuition===170000""")
    page.reload()
    assert ev("state.customUnis.length===1 && state.customUnis[0].p==='Тестовое направление'")
    page.click("#navUnis")
    page.click("#btnToggleAdd")
    page.fill("#customUniName", "Другой вуз")
    page.fill("#customProgName", "Другое направление")
    page.fill("#customPaid", "120")
    ev("()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}}")
    page.click("#addUniForm [type=submit]")
    assert ev("!byId('storageNotice').hidden && feedback.textContent.includes('не сохранены')")
    page.reload()
    assert ev("state.customUnis.length===1")
    for width in [320, 375, 390, 768, 1280, 1920]:
        page.set_viewport_size({"width": width, "height": 844})
        for size in ["100%", "200%"]:
            for section in ["Home", "Calc", "Unis", "Mocks"]:
                overflow = ev("""([size,section])=>{
                  document.documentElement.style.fontSize=size;
                  switchScreen(section);
                  addUniForm.hidden=false;
                  const nodes=document.querySelectorAll('.screen.active button, .screen.active input, .nav-btn');
                  return [...nodes].filter(el=>el.offsetWidth && !el.closest('details:not([open])'))
                    .filter(el=>el.getBoundingClientRect().right>innerWidth+1)
                    .map(el=>el.id||el.className);
                }""", [size, section])
                assert not overflow, (width, size, section, overflow)
    assert not errors, errors
    browser.close()
    print("Keyboard, share dialog, custom entries and responsive layouts OK")
