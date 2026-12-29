"""Ege.calc 3.8. Use the same local server and Chromium as the other mobile checks."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    p = browser.new_page(viewport=dict(width=390, height=844), has_touch=True, is_mobile=True,
                         timezone_id='Asia/Yekaterinburg', locale='ru-RU', reduced_motion='reduce')
    p.set_default_timeout(7000)
    # Just after local midnight on 3 January, still 2 January UTC.
    p.clock.set_fixed_time("2027-01-02T19:15:00Z")
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(os.getenv('EGE_URL', 'http://localhost:8766/'))
    ev, tap = p.evaluate, p.tap

    def layouts():
        for width, theme in [(320,'light'),(360,'forest'),(390,'amoled'),(430,'sand'),(768,'dark')]:
            p.set_viewport_size(dict(width=width,height=844))
            ev("theme=>{state.theme=theme;applyLook()}",theme)
            assert ev("""[document.documentElement,...document.querySelectorAll(
               '.screen.active,dialog[open],#activity,.scorePlot,.scoreGrid,.heatLayout,.heatKey,.heatRuns,.heatTotals'
               )].every(el=>el.scrollWidth<=el.clientWidth+1)"""), (width,theme)
        p.set_viewport_size(dict(width=390,height=844))

    tap('#navMocks')
    p.select_option('#singleMockSubjInput','inf')
    assert not p.is_visible('#singleMockChart') and not p.is_visible('#mockModeSingle .scorePlot input')
    ev("""()=>{
      state.subjectGoals={inf:80};
      state.singleMocks=Array.from({length:10},(_,i)=>{
        const id=Date.now()-(9-i)*dayMs;
        return {id,s:'inf',d:diary.date(localDay(id),{day:'2-digit',month:'2-digit'}),v:10*(i+1)};
      });
      renderSingleMocks();
    }""")
    grid = '#mockModeSingle .scoreGrid strong'
    assert p.locator(grid).all_text_contents()==['10','55','100','90','80','55']
    assert '25 б.' in p.inner_text('.scoreSpread summary')
    slider = p.locator('#mockModeSingle .scorePlot input')
    assert slider.input_value()=='9'
    slider.tap(position={'x':10,'y':60})
    assert 'Ещё 70' in p.inner_text('#singleMockChartLatest')
    slider.press('ArrowRight')
    assert 'Ещё 60' in p.inner_text('#singleMockChartLatest')
    slider.press('End')
    assert 'Выше на 20' in p.inner_text('#singleMockChartLatest')
    layouts()
    tap('[data-range="7"]')
    assert p.locator(grid).all_text_contents()==['40','70','100','90','80','—']
    ev("""()=>{state.singleMocks=[{id:Date.now(),v:0,s:'inf',d:'03.01'}];renderSingleMocks()}""")
    assert p.locator(grid).all_text_contents()==['0','0','0','—','—','—']
    assert not slider.is_visible() and 'NaN' not in ev('singleMockChart.outerHTML')

    # Equal totals can hide opposite changes. Partial arrays and totals alone are not snapshots.
    ev("""()=>{
      const attempt=(id,n)=>{const points=SUBJECTS.inf.tasks.map((max,i)=>max-Number(i===n));
        return {id:Date.now()-id,s:'inf',v:SUBJECTS.inf.scale[SUBJECTS.inf.max-1],points,d:'03.01'}};
      state.singleMocks=[attempt(4,4),{...attempt(3,6),points:[0]},attempt(2,13),attempt(1,13)];
      state.fullMocks=[{id:Date.now(),sum:200,scores:{inf:60,rus:60,math:80},d:'03.01'}];
      renderSingleMocks();
    }""")
    tap('#personalInsights button')
    assert 'восстановить' in p.inner_text('#compareResult')
    tap('#comparePick .detailFilter')
    assert p.locator('#comparePick select').first.locator('option').count()==3
    assert 'одинаковые' in p.inner_text('#compareResult')
    a = p.locator('#comparePick select').first
    a.select_option('0')
    assert p.locator('.taskLines .diffLine:visible span').all_text_contents()==['№ 5','№ 14']
    assert p.locator('.taskLines .diffLine:visible strong').all_text_contents()==['+1','-1']
    assert p.locator('#compareResult .scoreShift b').inner_text()=='0'
    tap('#compareResult .statModes button:last-child')
    assert p.locator('.taskLines .diffLine:visible').count()==27
    layouts()
    a.select_option(p.locator('#comparePick select').last.input_value())
    assert 'две разные работы' in p.inner_text('#compareResult')
    tap('#compareDialog button')
    ev("""()=>{
      const today=studyToday();
      state.lessons={};
      function add(days,s,minutes,rows=[[5,5,4]]) {
        state.lessons[crypto.randomUUID()]={day:today-days,s,minutes,rows,note:'',updated:Date.now()};
      }
      add(0,'inf',15,[[5,3,1],[14,7,6]]);
      add(0,'inf',45);
      add(1,'math',60);
      add(3,'inf',95);
      add(4,'inf',30);
      add(5,'inf',10);
      add(6,'inf',20);
      add(-1,'inf',30);
      state.lessons[crypto.randomUUID()]={deleted:true,updated:Date.now()};
      state.studyDone={[today-1+'-inf']:'№ 14'};
    }""")
    tap('#tabCalendar')
    assert p.locator('#activity [data-heat]').count()==91
    assert p.locator('.heatTotals b').all_text_contents()==['2 ч','20','15']
    p.select_option('#heatSubject','inf')
    assert p.locator('.heatTotals b').all_text_contents()==['1 ч','15','11']
    assert p.locator('#activity .heatRuns b').all_text_contents()==['2 дня','4 дня']
    selected = '#activity [data-heat][aria-pressed=true]'
    assert p.get_attribute(selected,'data-count')=='3'
    tap('[data-metric=total]')
    assert '15' in p.get_attribute(selected,'aria-label')
    tap('[data-metric=records]')
    assert p.get_attribute(selected,'data-count')=='4'
    tap('[data-metric=minutes]')
    layouts()
    day = ev('studyToday()')
    tap(f'[data-heat="{day-3}"]')
    assert 'декабрь 2026' in p.inner_text('.heatPeriod').lower()
    assert p.locator('.heatTotals b').all_text_contents()==['2 ч 35 мин','20','16']
    assert p.get_attribute(selected,'data-count')=='4'
    tap('#heatMonth')
    assert p.input_value('#diaryFilter')=='inf'
    assert 'декабрь 2026' in p.inner_text('.dNav').lower()
    assert '2 ч 35 мин' in p.inner_text('#diaryBody')
    tap('#diaryBody [data-shift="1"]')
    assert '11 из 15' in p.text_content('#diaryBody')
    assert p.locator('#diaryBody .heatRuns b').all_text_contents()==['2 дня','4 дня']
    layouts()
    tap('#diaryClose')
    p.select_option('#heatSubject','rus')
    assert p.locator('.heatTotals b').all_text_contents()==['0 мин','0','0']
    assert p.locator('#activity .heatRuns b').all_text_contents()==['0 дней','0 дней']
    assert not errors,errors
    browser.close()
    print('Score history, point picking, task comparisons, activity, local months, streaks and mobile layouts OK')
