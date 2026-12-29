// The caller has already applied the date and exam-set filters.
const mockAnalytics=(()=>{
  const format=n=>n==null?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:1});
  function measures(items,mean){
    const n=items.length;
    return {
      low:items.reduce((min,m)=>Math.min(min,m.val),Infinity),
      deviation:n<2?null:items.reduce((sum,m)=>sum+Math.abs(m.val-mean),0)/n,
      rolling:[3,5,10].map(size=>n<size?null:items.slice(-size).reduce((sum,m)=>sum+m.val,0)/size)
    };
  }
  function statistics(items,stats,target){
    const {low,deviation,rolling}=measures(items,stats.mean);
    const cell=(label,n)=>`<div>${label}<strong>${format(n)}</strong></div>`;
    const n=items.length;
    return `${target===null?'<small class="muted">Цель профиля относится к другому набору ЕГЭ.</small>':''}
      <section class="scorePeriod">
        <h3>За период <span>${n} ${words(n,['работа','работы','работ'])}</span></h3>
        <div class="scoreGrid">${cell('Минимум',low)}${cell('Средний',stats.mean)}${cell('Лучший',stats.best)}</div>
        <h3>Средний за последние</h3>
        <div class="scoreGrid">${[3,5,10].map((size,i)=>cell(size+(size===3?' работы':' работ'),rolling[i])).join('')}</div>
        ${n<10?'<small>Прочерк означает, что в периоде мало работ.</small>':''}
      </section>
      <details class="scoreSpread"><summary>Стабильность <b>${n<2?'—':'разброс '+format(deviation)+' б.'}</b></summary>
      ${n<2?'Нужны хотя бы две работы за период.':'Разброс — среднее расстояние от каждого результата до среднего балла за период. Чем он меньше, тем стабильнее результаты.'}</details>`;
  }
  // Use equal spacing for attempts (including multiple attempts on a single day).
  function draw(svg,items,maxVal,target,stats){
    const latest=byId(svg.id+'Latest'),goal=byId(svg.id+'Goal');
    const last=items.length-1;
    const left=31,right=294,top=12,bottom=111;
    const x=i=>last?left+i*(right-left)/last:(left+right)/2;
    const min=items.reduce((a,m)=>Math.min(a,m.val),target??maxVal);
    const max=items.reduce((a,m)=>Math.max(a,m.val),target??0);
    const step=maxVal>100?20:10;
    const low=Math.max(0,Math.floor((min-step/2)/step)*step);
    const high=Math.min(Math.max(maxVal,max),Math.ceil((max+step/2)/step)*step);
    const y=v=>bottom-(bottom-top)*(v-low)/(high-low);
    const positions=items.map((m,i)=>x(i)+','+y(m.val)).join(' ');
    const uid=svg.id+'Area';
    const ticks=[low,Math.round((high+low)/2),high];
    const dates=last>0?[0,last]:[0];

    svg.innerHTML=ticks.map(v=>`<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}"/>
      <text x="23" y="${y(v)+4}" text-anchor="end" font-size="11">${v}</text>`).join('')+
      dates.map(i=>`<text x="${x(i)}" y="134" text-anchor="middle" font-size="11">${safe(items[i].d)}</text>`).join('')+
      (last?`<text x="162" y="134" text-anchor="middle" font-size="11">${last>24?'Нажми на график':'Нажми на точку'}</text><defs><linearGradient id="${uid}" x2="0" y2="1">
        <stop stop-color="var(--purple)" stop-opacity=".29"/><stop offset="1" stop-color="var(--purple)" stop-opacity=".01"/>
        </linearGradient></defs><polygon fill="url(#${uid})" points="${left},${bottom} ${positions} ${right},${bottom}"/>`:'')+
      (target==null?'':`<line class="target" x1="${left}" x2="${right}" y1="${y(target)}" y2="${y(target)}" stroke-dasharray="5 4" stroke-width="1.6"/>`)+
      `<polyline fill="none" stroke="var(--purple)" stroke-width="2.5" stroke-linejoin="round" points="${positions}"/>`+
      (last>24?'':items.map((m,i)=>`<circle cx="${x(i)}" cy="${y(m.val)}" r="3" fill="var(--purple)"/>`).join(''))+
      `<g class="pickedScore"><line y2="${bottom}" stroke-dasharray="3 3"/><circle r="9" fill="var(--purple)" opacity=".22"/>
         <circle r="5" fill="var(--purple)" stroke="var(--card)" stroke-width="2"/></g>`;
    const marker=svg.querySelector('.pickedScore');
    latest.innerHTML='<div class="scoreReadout" aria-live="polite"></div>';
    goal.innerHTML=statistics(items,stats,target);
    const range=svg.nextElementSibling;
    range.hidden=!last;
    function pick(i){
      const m=items[i],delta=i?m.val-items[i-1].val:0;
      const gap=target-m.val;
      const label=(i===last?'Последний':'№ '+(i+1))+' · '+diary.date(localDay(m.id),{day:'numeric',month:'short',year:'numeric'});
      const note=gap>0?'Ещё '+gap+' б.':gap===0?'Цель достигнута':'Выше на '+(-gap)+' б.';
      const change=i?`<small class="${delta>0?'mock-delta-up':delta<0?'mock-delta-dn':''}" title="К предыдущему пробнику">${signed(delta)}</small>`:'';
      latest.firstElementChild.innerHTML=`<div>${label}<strong>${m.val} ${change}</strong></div>
        ${target===null?'':`<div><span>Цель · ${target}</span><b>${note}</b></div>`}`;
      const readout=label+', '+m.val+' б.'+(target===null?'':', цель '+target+', '+note);
      svg.setAttribute('aria-label','Динамика баллов. '+readout);
      if(last)range.setAttribute('aria-valuetext',readout);
      marker.setAttribute('transform','translate('+x(i)+' 0)');
      marker.firstElementChild.setAttribute('y1',y(m.val));
      for(const c of marker.querySelectorAll('circle'))c.setAttribute('cy',y(m.val));
    }
    range.oninput=null;
    if(last){
      range.max=last;
      range.value=last;
      range.oninput=()=>pick(+range.value);
    }
    pick(last);
  }
  return {draw};
})();
