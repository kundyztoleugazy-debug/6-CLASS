"use strict";
const app = document.querySelector("#app");
const sync = document.querySelector("#sync");
const mode = document.querySelector("#mode");
const classes = ["А","Б","В","Г"];
const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const copy = value => JSON.parse(JSON.stringify(value));
const robot = '<path d="M45 111Q19 112 20 140Q20 156 39 153L54 148M163 115Q203 104 211 125Q216 139 199 145L163 146" fill="none" stroke="#b7a1ff" stroke-width="13" stroke-linecap="round"/><path d="M104 61V36L122 25" fill="none" stroke="#e6d8ff" stroke-width="7" stroke-linecap="round"/><circle cx="125" cy="24" r="11" fill="#ffce74"/><rect x="45" y="56" width="123" height="111" rx="28" fill="#bba7ff" stroke="#291a51" stroke-width="5"/><rect x="57" y="73" width="98" height="66" rx="20" fill="#29204f"/><ellipse cx="83" cy="103" rx="10" ry="14" fill="#8ef4da"/><ellipse cx="130" cy="103" rx="10" ry="14" fill="#8ef4da"/><path d="M98 118Q106 129 115 118" fill="none" stroke="#8ef4da" stroke-width="4" stroke-linecap="round"/><rect x="88" y="147" width="35" height="8" rx="4" fill="#6e51cf"/>';
const samples = {
  А: robot,
  Б: '<path d="M145 137Q224 126 207 58Q191 90 156 93Z" fill="#ef874a" stroke="#6a3344" stroke-width="5"/><path d="M59 101L52 40L102 71H128L174 39L167 105Q163 145 114 153Q62 150 59 101Z" fill="#ff9961" stroke="#6a3344" stroke-width="5"/><path d="M66 113L111 137L160 112Q153 148 114 153Q76 151 66 113" fill="#ffe8ce"/><ellipse cx="91" cy="104" rx="6" ry="8" fill="#352744"/><ellipse cx="137" cy="104" rx="6" ry="8" fill="#352744"/><ellipse cx="114" cy="127" rx="8" ry="5" fill="#352744"/>',
  В: '<path d="M75 112Q19 93 22 133L81 148M151 112Q207 93 213 133L151 148" fill="#f3a665" stroke="#342456" stroke-width="5"/><path d="M115 61V38H139" fill="none" stroke="#614bb0" stroke-width="7"/><circle cx="143" cy="38" r="7" fill="#f3a665"/><rect x="57" y="60" width="115" height="99" rx="41" fill="#a99aff" stroke="#342456" stroke-width="5"/><ellipse cx="91" cy="105" rx="17" ry="20" fill="#433671"/><ellipse cx="139" cy="105" rx="17" ry="20" fill="#433671"/><circle cx="88" cy="100" r="5" fill="#a4f5e4"/><circle cx="136" cy="100" r="5" fill="#a4f5e4"/>',
  Г: '<path d="M119 24Q121 56 158 92Q184 121 157 148Q139 167 112 163Q65 168 59 131Q54 104 80 79Q106 54 119 24Z" fill="#72dfd6" stroke="#265d79" stroke-width="5"/><path d="M36 150Q74 130 103 153Q133 173 193 148" fill="none" stroke="#8b73ed" stroke-width="9" stroke-linecap="round"/><ellipse cx="94" cy="110" rx="7" ry="10" fill="#29374c"/><ellipse cx="134" cy="110" rx="7" ry="10" fill="#29374c"/><path d="M154 66L159 78L173 79L163 87L166 100L154 93L142 100L145 87L135 79L149 78Z" fill="#ffcd70"/>'
};
let student, teacher, key = "", view = "entry", letter = "А", question = 0;
let busy = false, changed = false, action = null, selectedTeacher = "", filter = "";
const statuses = {theory:"Теория",practice:"Рисует",done:"Сдано"};
const total = attempt => Array.isArray(attempt.rubric) ? attempt.theory + attempt.rubric.reduce((a,b)=>a+b,0) : null;

async function api(path, args) {
  const response = await fetch("/api/" + path, {method:"POST", headers:{"Content-Type":"application/json"},body:JSON.stringify(args)});
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
function error(message) {
  const target = document.querySelector("#error");
  if (target) target.textContent = message;
  sync.textContent = message;
}
function entry() {
  view = "entry";
  mode.textContent = "Кабинет учителя";
  app.innerHTML = `
  <div class="landing">
    <section class="hero">
      <span class="eyebrow">Информатика · 6 класс · 2 четверть</span>
      <h1>Векторная<br>графика</h1>
      <p>СОР №2. Ответь на вопросы и нарисуй героя в векторном редакторе.</p>
      <svg class="hero-art" viewBox="0 0 235 187" aria-hidden="true"><path d="M13 43L25 34L35 49L48 41M183 53L194 42L208 50L223 29" fill="none" stroke="#8ef4da" stroke-width="2"/><circle cx="194" cy="42" r="3.5" fill="#8ef4da"/><circle cx="25" cy="34" r="3.5" fill="#8ef4da"/>${robot}</svg>
      <div class="metrics"><span><strong>20</strong>баллов</span><span><strong>30</strong>минут</span><span><strong>2</strong>части</span></div>
    </section>
    <section class="card entry">
      <h2>Войти в СОР</h2>
      <span class="muted">Выбери класс и введи код учителя.</span>
      <form id="entry-form">
        <div><label>Класс</label><div class="class-picker">${classes.map(c=>`<button type="button" class="quiet ${c===letter?"selected":""}" aria-pressed="${c===letter}" data-class="${c}">6${c}</button>`).join("")}</div></div>
        <label>Имя и фамилия<input name="name" autocomplete="off" maxlength="80" required placeholder="Например, Айша Садыкова"></label>
        <label>Код класса<input name="code" autocomplete="off" maxlength="12" required placeholder="Восемь символов"></label>
        <button>Начать работу →</button><span id="error" class="error" role="alert"></span>
      </form>
    </section>
    <details class="card reference"><summary>Краткий справочник для повторения</summary>
      <p class="muted small">Откроется только до начала попытки.</p>
      <div class="ref-grid"><p><strong>Растр и вектор</strong><br>Растр состоит из пикселей и подходит для фото, но при увеличении может стать зернистым. Вектор состоит из фигур и путей, масштабируется и подходит для схем и логотипов.</p><p><strong>Фигуры и цвет</strong><br>Используй прямоугольник, эллипс, многоугольник, линию и текст. Заливка окрашивает внутреннюю часть фигуры, контур — её границу.</p><p><strong>Перо, узлы и слои</strong><br>«Перо» строит путь по точкам. «Узлы» меняют его форму. Группа перемещает детали вместе. Верхний слой перекрывает нижний.</p></div>
    </details>
  </div>`;
  app.querySelectorAll("[data-class]").forEach(button => button.onclick = () => {
    letter = button.dataset.class;
    app.querySelectorAll("[data-class]").forEach(item => {
      item.classList.toggle("selected", item === button);
      item.setAttribute("aria-pressed", item === button);
    });
  });
  document.querySelector("#entry-form").onsubmit = async event => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
      const form = new FormData(event.target);
      student = await api("start",{letter,name:form.get("name"),code:form.get("code")});
      localStorage.setItem("sor-attempt",student.token);
      renderStudent();
    } catch (e) { error(e.message); } finally { button.disabled = false; }
  };
}
function renderStudent() {
  view = "student";
  mode.hidden = true;
  if (student.stage === "theory") theory();
  else if (student.stage === "practice") editor();
  else result();
}
function full(q, value) {
  if (q.kind === "one") return Number.isInteger(value);
  if (q.kind === "multi") return Array.isArray(value) && value.length === 2;
  return Array.isArray(value) && value.length === q.rows.length && value.every(Number.isInteger) && new Set(value).size === value.length;
}
function theory() {
  const q = student.questions[question];
  const value = student.answers[question];
  const rows = q.rows?.map((name,i)=>`<label class="match">${safe(name)}<select data-row="${i}"><option value="">Выбери ответ</option>${q.options.map((option,j)=>`<option value="${j}" ${value?.[i]===j?"selected":""}>${safe(option)}</option>`).join("")}</select></label>`).join("");
  app.innerHTML = `<section class="narrow"><p class="muted">6${student.letter} · ${safe(student.name)} · СОР №2</p>
    <div class="progress">${student.questions.map((item,i)=>`<button class="quiet ${i===question?"selected":""}" aria-label="Вопрос ${i+1}${full(item,student.answers[i])?", отвечен":""}" data-q="${i}">${i+1}${full(item,student.answers[i])?" ✓":""}</button>`).join("")}</div>
    <div class="card question"><div class="guide"><strong>Теория · вопрос ${question+1} из 8</strong><span class="pill">1 балл</span></div>
    <h2>${safe(q.title)}</h2>
    ${rows ?? q.options.map((option,i)=>`<label class="option"><input name="choice" type="${q.kind==="multi"?"checkbox":"radio"}" value="${i}" ${(Array.isArray(value)?value.includes(i):value===i)?"checked":""}> ${safe(option)}</label>`).join("")}
    <div class="row question-footer"><button class="quiet" id="back" ${question===0?"disabled":""}>← Назад</button>
    <button id="next">${question===7?"Перейти к практике →":"Дальше →"}</button></div><span id="error" class="error" role="alert"></span></div></section>`;
  app.querySelectorAll("[data-q]").forEach(b=>b.onclick=()=>go(Number(b.dataset.q)));
  app.querySelectorAll("input,select").forEach(input=>input.onchange=()=>{
    if(q.kind==="one") student.answers[question]=Number(input.value);
    else if(q.kind==="multi"){
      const picks=[...app.querySelectorAll("input:checked")].map(el=>Number(el.value));
      if(picks.length>2){input.checked=false;return error("Выбери ровно два утверждения.");}
      student.answers[question]=picks;
    } else student.answers[question]=[...app.querySelectorAll("select")].map(el=>el.value===""?null:Number(el.value));
    document.querySelector("#error").textContent="";
    const tab=app.querySelector(`[data-q="${question}"]`);
    tab.textContent=String(question+1)+(full(q,student.answers[question])?" ✓":"");
    dirty("Ответ на вопрос "+(question+1));
  });
  document.querySelector("#back").onclick=()=>go(question-1);
  document.querySelector("#next").onclick=()=>{
    if(question<7)return go(question+1);
    const missing=student.questions.findIndex((item,i)=>!full(item,student.answers[i]));
    if(missing>=0){go(missing);return error("Заверши ответы на все вопросы.");}
    if(confirm("Перейти к практике? Ответы на теорию будут зафиксированы.")) requestAction("practice");
  };
}
function go(index){question=index;dirty("Открыт вопрос "+(index+1));theory();}
function dirty(activity){student.activity=activity;changed=true;if(!busy)sync.textContent="Сохранение…";}
function requestAction(value){action=value;changed=true;document.querySelectorAll("#next,#submit").forEach(b=>b.disabled=true);save();}
async function save(force=false) {
  if(!student || student.stage==="done" || busy || drag || (!changed && !force))return;
  const requested=action;
  changed=false;busy=true;
  try {
    const state=await api("save",{token:student.token,revision:student.revision,answers:student.answers,drawing:student.drawing,edits:student.edits,activity:student.activity,flags:student.flags,action:requested});
    student.revision=state.revision;
    if(requested){action=null;student=state;renderStudent();}
    sync.textContent=changed?"Сохранение…":"✓ Сохранено";
  } catch(e) {
    changed=!requested;
    action=null;
    error(e.message);
    document.querySelectorAll("#next,#submit").forEach(b=>b.disabled=false);
  } finally {busy=false;if(action)save();}
}
setInterval(()=>{if(view==="student")save();},700);
setInterval(()=>{if(view==="student" && !document.hidden)save(true);},7000);
document.addEventListener("visibilitychange",()=>{
  if(view==="student" && student?.stage!=="done" && document.hidden){
    student.flags++;student.activity="Уход со вкладки";changed=true;sync.textContent="Сохранение…";save();
  }
});
document.addEventListener("paste",event=>{
  if(view==="student" && student?.stage!=="done"){
    event.preventDefault();error("Вставка во время СОР отключена.");
  }
});
window.addEventListener("beforeunload",event=>{if(student?.stage!=="done" && (changed||busy)){event.preventDefault();}});

const toolLabels = {select:"↖ Выбор",nodes:"◇ Узлы",rect:"□ Прямоуг.",round:"▢ Скругл.",ellipse:"○ Эллипс",polygon:"△ Полигон",line:"╱ Линия",pen:"✎ Перо",text:"T Текст"};
const hints = {select:"Перетащи объект. Shift + щелчок добавляет объект к выделению.",nodes:"Выбери путь «Пера», затем перетащи один из его узлов.",pen:"Щёлкай по листу. Первый узел замыкает путь. Enter завершает открытую линию. Shift + щелчок добавляет закругление в узле.",text:"Введи надпись в верхней панели и щёлкни по листу."};
let tool="select", layer=0, fill="#a991ff", stroke="#372663", width=3, caption="", zoom=100;
let selected=[], undo=[], redo=[], draft=null, drag=null, points=[];
const n = value => Number.isFinite(Number(value)) ? Math.max(-5000,Math.min(5000,Number(value))) : 0;
const color = value => /^#[\da-f]{6}$/i.test(value) ? value : "none";
const uid = () => Math.random().toString(36).slice(2)+Date.now().toString(36);
function pathData(vector) {
  const p=vector.points;
  if(!p?.length)return "";
  let d=`M ${n(p[0].x)} ${n(p[0].y)}`;
  const count=vector.closed?p.length:p.length-1;
  for(let i=1;i<=count;i++){
    const point=p[i%p.length];
    const next=p[(i+1)%p.length];
    const prev=p[i-1];
    if(point.smooth && (vector.closed || i<p.length-1)){
      const startX=(n(prev.x)+3*n(point.x))/4, startY=(n(prev.y)+3*n(point.y))/4;
      const endX=(n(next.x)+3*n(point.x))/4, endY=(n(next.y)+3*n(point.y))/4;
      d+=` L ${startX} ${startY} Q ${n(point.x)} ${n(point.y)} ${endX} ${endY}`;
    } else d+=` L ${n(point.x)} ${n(point.y)}`;
  }
  return d+(vector.closed?" Z":"");
}
function shape(s, interactive=false){
  if(!s || typeof s!=="object")return "";
  const x=n(s.x), y=n(s.y), w=n(s.w), h=n(s.h);
  const attr=`fill="${color(s.fill)}" stroke="${color(s.stroke)}" stroke-width="${Math.max(0,Math.min(20,n(s.width)))}" stroke-linejoin="round" stroke-linecap="round"${interactive?` data-shape="${safe(s.id)}"`:""}`;
  switch(s.type){
    case "rect": case "round":return `<rect ${attr} x="${x}" y="${y}" width="${Math.max(0,w)}" height="${Math.max(0,h)}" rx="${s.type==="round"?Math.min(w/3,h/3,24):0}"/>`;
    case "ellipse":return `<ellipse ${attr} cx="${x+w/2}" cy="${y+h/2}" rx="${Math.max(0,w/2)}" ry="${Math.max(0,h/2)}"/>`;
    case "polygon":return `<polygon ${attr} points="${x+w/2},${y} ${x+w},${y+h} ${x},${y+h}"/>`;
    case "line":return `<line ${attr} x1="${x}" y1="${y}" x2="${x+w}" y2="${y+h}"/>`;
    case "pen":return `<path ${attr} d="${pathData(s)}"/>`;
    case "text":return `<text ${attr} x="${x}" y="${y}" font-family="sans-serif" font-size="27" font-weight="700">${safe(s.caption)}</text>`;
    default:return "";
  }
}
function drawingMarkup(drawing,interactive=false){
  return [0,1].map(z=>{
    const objects=drawing.filter(s=>s?.layer===z);
    const emitted=new Set();
    return `<g id="layer-${z}">${objects.map(s=>{
      if(!s.group)return shape(s,interactive);
      if(emitted.has(s.group))return "";
      emitted.add(s.group);
      return `<g>${objects.filter(item=>item.group===s.group).map(item=>shape(item,interactive)).join("")}</g>`;
    }).join("")}</g>`;
  }).join("");
}
function image(drawing,cls="preview"){
  return `<svg class="${cls}" viewBox="0 0 600 380" aria-label="Рисунок ученика" xmlns="http://www.w3.org/2000/svg"><rect width="600" height="380" fill="white"/>${drawingMarkup(drawing)}</svg>`;
}
function download(name,data,mime){
  const url=URL.createObjectURL(new Blob([data],{type:mime}));
  const a=Object.assign(document.createElement("a"),{href:url,download:name});
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportSvg(drawing){download("vector-sor.svg",image(drawing),"image/svg+xml");}
function editor(){
  const [name,theme,details,bend,text]=student.variant;
  app.innerHTML=`<div class="guide"><p class="muted">6${student.letter} · ${safe(student.name)} · СОР №2</p><span class="pill">Практика · 12 баллов</span></div>
  <div class="work"><aside class="card">
    <span class="eyebrow" style="color:#6548c9">${safe(theme)}</span>
    <h2>${safe(name)}</h2>
    <svg class="sample" viewBox="0 0 235 187" aria-label="Пример персонажа">${samples[student.letter]}</svg>
    <p class="sample-title">Ориентир для своего рисунка</p>
    <p>${safe(details)}</p>
    <ol class="small"><li>Собери героя из фигур минимум <strong>трёх типов</strong>.</li><li>Используй две разные заливки и видимый контур.</li><li>Нарисуй деталь инструментом «Перо». ${safe(bend)} Затем измени один узел.</li><li>Добавь текст «${safe(text)}».</li><li>Выдели и сгруппируй две парные детали.</li><li>Используй оба слоя. Продумай, какая деталь перекрывает другую.</li></ol>
    <button id="submit">Сдать работу →</button><p id="error" class="error small" role="alert"></p>
  </aside><section class="editor" aria-label="Векторный редактор">
    <div class="editor-top"><span>◇ Векторный редактор</span><button class="quiet" id="export">SVG ↓</button></div>
    <div class="controls">
      <button class="quiet" data-op="undo" title="Отменить">↶</button><button class="quiet" data-op="redo" title="Повторить">↷</button>
      <label>Заливка <input type="color" id="fill" value="${color(fill)==="none"?"#ffffff":fill}"></label><button class="quiet" data-op="nofill" title="Убрать заливку">∅</button>
      <label>Контур <input type="color" id="stroke" value="${color(stroke)==="none"?"#000000":stroke}"></label><button class="quiet" data-op="nostroke" title="Убрать контур">∅</button>
      <label>Толщина <input id="width" type="range" min="1" max="12" value="${width}" style="width:55px"></label>
      <button class="quiet" data-op="group">Группа</button><button class="quiet" data-op="ungroup">Разгрупп.</button>
      <button class="quiet" data-op="up" title="Вперёд в слое">↑</button><button class="quiet" data-op="down" title="Назад в слое">↓</button>
      <button class="quiet" data-op="delete">Удалить</button><label>Масштаб <select id="zoom"><option>75</option><option selected>100</option><option>125</option><option>150</option></select>%</label>
      <label id="caption-wrap">Текст <input id="caption" type="text" maxlength="40" value="${safe(caption)}" placeholder="Надпись"></label>
      <button class="quiet" id="end-path" hidden>Завершить путь</button><button class="quiet" id="close-path" hidden>Замкнуть путь</button>
    </div>
    <div class="editor-body">
      <nav class="tools" aria-label="Инструменты">${Object.entries(toolLabels).map(([v,label])=>`<button class="quiet tool" data-tool="${v}">${label}</button>`).join("")}</nav>
      <div class="stage"><svg id="canvas" class="canvas" viewBox="0 0 600 380" aria-label="Лист для рисунка"></svg></div>
      <div class="layers"><strong>Слои</strong><button class="quiet" data-layer="1">2 · Детали</button><button class="quiet" data-layer="0">1 · Основа</button><button class="quiet" data-op="toLayer" title="Перенести выделение на выбранный слой">Перенести</button></div>
    </div><div class="editor-foot" id="hint"></div></section></div>`;
  app.querySelectorAll("[data-tool]").forEach(b=>b.onclick=()=>{
    tool=b.dataset.tool;points=[];draft=null;
    dirty("Инструмент «"+toolLabels[tool].slice(2)+"»");paint();
    if(tool==="text")document.querySelector("#caption").focus();
  });
  app.querySelectorAll("[data-layer]").forEach(b=>b.onclick=()=>{layer=Number(b.dataset.layer);dirty("Слой «"+(layer?"Детали":"Основа")+"»");paint();});
  app.querySelectorAll("[data-op]").forEach(b=>b.onclick=()=>operation(b.dataset.op));
  for(const field of ["fill","stroke","width"]){
    document.querySelector("#"+field).onchange=e=>applyStyle(field,field==="width"?Number(e.target.value):e.target.value);
  }
  document.querySelector("#caption").oninput=e=>caption=e.target.value;
  document.querySelector("#zoom").onchange=e=>{zoom=Number(e.target.value);paint();};
  document.querySelector("#zoom").value=zoom;
  document.querySelector("#end-path").onclick=()=>finishPath(false);
  document.querySelector("#close-path").onclick=()=>finishPath(true);
  document.querySelector("#export").onclick=()=>exportSvg(student.drawing);
  document.querySelector("#submit").onclick=()=>{
    if(!student.drawing.length)return error("Сначала создай рисунок.");
    if(confirm("Сдать работу? Рисунок больше нельзя будет изменить."))requestAction("submit");
  };
  const svg=document.querySelector("#canvas");
  svg.onpointerdown=pointerDown;
  svg.onpointermove=pointerMove;
  svg.onpointerup=pointerUp;
  svg.onpointercancel=()=>{if(drag?.before)student.drawing=drag.before;drag=null;draft=null;paint();};
  paint();
}
function paint(){
  const canvas=document.querySelector("#canvas");
  if(!canvas)return;
  canvas.style.maxWidth=zoom>100?"none":"610px";
  canvas.style.width=zoom+"%";
  canvas.style.cursor=tool==="select"?"default":"crosshair";
  canvas.innerHTML=drawingMarkup(student.drawing,true)+(draft?shape(draft):"")
    +(points.length?`<polyline points="${points.map(p=>p.x+","+p.y).join(" ")}" fill="none" stroke="#7a4df2" stroke-width="2"/>${points.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="4" fill="#8455eb"/>`).join("")}`:"");
  for(const item of selected){
    const el=[...canvas.querySelectorAll("[data-shape]")].find(e=>e.dataset.shape===item);
    if(!el)continue;
    const b=el.getBBox();
    const vector=student.drawing.find(s=>s.id===item);
    canvas.insertAdjacentHTML("beforeend",`<rect x="${b.x-4}" y="${b.y-4}" width="${b.width+8}" height="${b.height+8}" fill="none" stroke="#7047e8" stroke-dasharray="5 4" pointer-events="none"/>`);
    if(tool==="nodes" && vector.type==="pen"){
      canvas.insertAdjacentHTML("beforeend",vector.points.map((p,i)=>`<rect data-node="${i}" data-path="${safe(item)}" x="${p.x-5}" y="${p.y-5}" width="10" height="10" fill="white" stroke="#7047e8" stroke-width="2"/>`).join(""));
    }
  }
  app.querySelectorAll("[data-tool]").forEach(b=>b.classList.toggle("selected",b.dataset.tool===tool));
  app.querySelectorAll("[data-layer]").forEach(b=>b.classList.toggle("selected",Number(b.dataset.layer)===layer));
  document.querySelector("#caption-wrap").style.display=tool==="text"?"flex":"none";
  document.querySelector("#end-path").hidden=tool!=="pen";
  document.querySelector("#close-path").hidden=tool!=="pen";
  document.querySelector("#end-path").disabled=points.length<2;
  document.querySelector("#close-path").disabled=points.length<3;
  document.querySelector("#hint").textContent=(hints[tool]??"Нажми на лист и протяни курсор, чтобы создать фигуру.")+" Выбрано: "+selected.length;
}
function commit(before,activity,id){
  undo.push(before);if(undo.length>35)undo.shift();
  redo=[];
  student.edits.push(id?{activity,id}:{activity});
  student.edits=student.edits.slice(-100);
  dirty(activity);paint();
}
function items(){return student.drawing.filter(s=>selected.includes(s.id));}
function applyStyle(field,value){
  if(field==="fill")fill=value;
  if(field==="stroke")stroke=value;
  if(field==="width")width=value;
  if(!selected.length)return;
  const before=copy(student.drawing);
  items().forEach(s=>s[field]=value);
  commit(before,field==="fill"?"Изменена заливка":"Изменён контур");
}
function operation(name){
  if(name==="nofill")return applyStyle("fill","none");
  if(name==="nostroke")return applyStyle("stroke","none");
  if(name==="undo"||name==="redo"){
    const from=name==="undo"?undo:redo, to=name==="undo"?redo:undo;
    if(from.length){to.push(copy(student.drawing));student.drawing=from.pop();selected=[];dirty(name==="undo"?"Отмена действия":"Повтор действия");paint();}
    return;
  }
  const target=items();
  if(!target.length)return error("Выдели объект инструментом «Выбор».");
  if(name==="group" && (target.length<2||new Set(target.map(s=>s.layer)).size>1))return error("Выдели Shift + щелчком две детали на одном слое.");
  document.querySelector("#error").textContent="";
  const before=copy(student.drawing);
  const label={group:"Создана группа",ungroup:"Группа разобрана",delete:"Удалён объект",toLayer:"Объект перенесён на другой слой",up:"Объект поднят",down:"Объект опущен"}[name];
  if(name==="group"){const group=uid();target.forEach(s=>s.group=group);}
  if(name==="ungroup")target.forEach(s=>delete s.group);
  if(name==="delete"){student.drawing=student.drawing.filter(s=>!selected.includes(s.id));selected=[];}
  if(name==="toLayer")target.forEach(s=>s.layer=layer);
  if(name==="up"||name==="down"){
    const other=student.drawing.filter(s=>!selected.includes(s.id));
    student.drawing=name==="up"?[...other,...target]:[...target,...other];
  }
  commit(before,label);
}
function locationOnCanvas(event){
  const svg=document.querySelector("#canvas");
  const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return {x:Math.max(0,Math.min(600,Math.round(p.x))),y:Math.max(0,Math.min(380,Math.round(p.y)))};
}
function newShape(type,attrs){return {id:uid(),type,layer,fill,stroke,width,...attrs};}
function insert(vector,activity){
  if(student.drawing.length>=120)return error("Достигнут предел в 120 объектов.");
  const before=copy(student.drawing);student.drawing.push(vector);selected=[vector.id];commit(before,activity,vector.id);
}
function finishPath(closed){
  if(points.length<(closed?3:2))return;
  const vector=newShape("pen",{points,closed,fill:closed?fill:"none"});points=[];insert(vector,"Построен путь «Пером»");
}
function pointerDown(event){
  if(event.button!==0||action)return;
  const pos=locationOnCanvas(event), el=event.target;
  document.querySelector("#error").textContent="";
  if(tool==="pen"){
    if(points.length>=3&&Math.hypot(points[0].x-pos.x,points[0].y-pos.y)<=9)return finishPath(true);
    if(points.length>=150)return error("Заверши текущий путь.");
    points.push({...pos,smooth:event.shiftKey});paint();return;
  }
  if(tool==="text"){
    if(!caption.trim())return error("Введи текст в верхней панели.");
    return insert(newShape("text",{...pos,caption:caption.trim(),stroke:"none",fill:fill==="none"?"#231845":fill}),"Добавлена надпись");
  }
  if(tool==="select"||tool==="nodes"){
    const item=student.drawing.find(s=>s.id===(el.dataset.path??el.dataset.shape));
    if(!item){selected=[];paint();return;}
    const ids=tool==="select"&&item.group?student.drawing.filter(s=>s.group===item.group).map(s=>s.id):[item.id];
    if(event.shiftKey && tool==="select")selected=ids.every(id=>selected.includes(id))?selected.filter(id=>!ids.includes(id)):[...new Set([...selected,...ids])];
    else if(!ids.every(id=>selected.includes(id)))selected=ids;
    if(!event.shiftKey && (tool==="select" || el.dataset.node!==undefined))
      drag={pos,before:copy(student.drawing),node:el.dataset.node,id:item.id, moved:false};
    paint();
  } else {
    draft=newShape(tool,{...pos,w:0,h:0,fill:tool==="line"?"none":fill});
    drag={pos};
  }
  event.currentTarget.setPointerCapture(event.pointerId);
}
function pointerMove(event){
  if(!drag)return;
  const p=locationOnCanvas(event), dx=p.x-drag.pos.x,dy=p.y-drag.pos.y;
  if(draft){
    const line=draft.type==="line";
    Object.assign(draft,{x:line?drag.pos.x:Math.min(p.x,drag.pos.x),y:line?drag.pos.y:Math.min(p.y,drag.pos.y),w:line?dx:Math.abs(dx),h:line?dy:Math.abs(dy)});
  } else if(drag.before){
    drag.moved=dx!==0||dy!==0;
    student.drawing=copy(drag.before);
    if(drag.node!==undefined){
      const point=student.drawing.find(s=>s.id===drag.id).points[Number(drag.node)];
      Object.assign(point,{x:p.x,y:p.y});
    } else {
      items().forEach(s=>{
        if(s.type==="pen")s.points.forEach(pt=>{pt.x+=dx;pt.y+=dy;});
        else {s.x+=dx;s.y+=dy;}
      });
    }
  }
  paint();
}
function pointerUp(){
  if(!drag)return;
  const before=drag.before, moved=drag.moved, id=drag.id, node=drag.node;
  drag=null;
  if(draft){
    const vector=draft;draft=null;
    if(vector.type==="line"?Math.hypot(vector.w,vector.h)>4:vector.w>4&&vector.h>4)insert(vector,"Создан объект «"+toolLabels[vector.type].slice(2)+"»");
    else paint();
  } else if(moved)commit(before,node===undefined?"Перемещён объект":"Изменён узел",id);
}
document.addEventListener("keydown",e=>{
  if(view!=="student"||student?.stage!=="practice"||/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName))return;
  if(e.key==="Enter"&&tool==="pen"){e.preventDefault();finishPath(false);}
  if(e.key==="Escape"){points=[];selected=[];paint();}
  if(e.key==="Delete"&&selected.length){e.preventDefault();operation("delete");}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();operation(e.shiftKey?"redo":"undo");}
});

function result(){
  const points=total(student);
  const practice=points===null?null:points-student.theory;
  sync.textContent="✓ Работа сдана";
  app.innerHTML=`<section class="card narrow"><span class="pill">Работа сдана</span><h1>Твой результат</h1>
    <p>${safe(student.name)} · 6${student.letter}</p>
    <div class="score">${points===null?student.theory:points} / ${points===null?8:20}</div>
    <p>Теория: <strong>${student.theory} / 8</strong> · Практика: <strong>${practice===null?"учитель проверяет":practice+" / 12"}</strong></p>
    ${points===null?'<p class="notice">Итог появится здесь после проверки рисунка. Эту страницу можно открыть снова на том же устройстве.</p>':""}
    ${image(student.drawing)}<div class="row actions"><button id="svg-result" class="quiet">Скачать свой SVG</button><button id="refresh-result" class="quiet">Обновить результат</button></div></section>`;
  document.querySelector("#svg-result").onclick=()=>exportSvg(student.drawing);
  document.querySelector("#refresh-result").onclick=refreshResult;
}
async function refreshResult(){
  try{
    const state=await api("resume",{token:student.token});
    if(JSON.stringify(state.rubric)!==JSON.stringify(student.rubric)){student=state;result();}
  }catch(e){error(e.message);}
}
function teacherLogin(){
  view="teacher";
  mode.textContent="Ко входу ученика";
  app.innerHTML=`<section class="card narrow"><h1>Кабинет учителя</h1><form id="teacher-login">
    <label>Ключ учителя<input name="key" type="password" required></label>
    <div class="actions"><button>Открыть кабинет</button></div><p id="error" class="error" role="alert"></p></form></section>`;
  document.querySelector("#teacher-login").onsubmit=async e=>{
    e.preventDefault();key=new FormData(e.target).get("key");
    try{teacher=await api("teacher",{key});dashboard();}catch(err){error(err.message);}
  };
}
function status(attempt){
  if(attempt.stage==="done")return total(attempt)===null?"На проверке":"Оценено";
  return Date.now()/1000-attempt.seen<25?statuses[attempt.stage]:"Нет связи";
}
function dashboard(){
  view="teacher";
  app.innerHTML=`<section class="dashboard"><div class="guide"><div><span class="eyebrow" style="color:#6548c9">СОР №2 · 6 класс</span><h1>Кабинет учителя</h1></div><button class="quiet" id="csv">Скачать CSV ↓</button></div>
    <div class="cards">${classes.map(c=>`<div class="card"><strong>6${c}</strong><span class="muted small">Код входа </span><code>${safe(teacher.codes[c])}</code></div>`).join("")}</div>
    <div class="card"><div class="guide"><h2>Работы учеников</h2><label>Класс <select id="filter"><option value="">Все классы</option>${classes.map(c=>`<option value="${c}">6${c}</option>`).join("")}</select></label></div>
    <p class="muted small">Список обновляется каждые 4 секунды. Уход со вкладки — сигнал для проверки учителем.</p><div id="attempts" class="table-wrap"></div></div>
    <div id="detail"></div></section>`;
  document.querySelector("#filter").value=filter;
  document.querySelector("#filter").onchange=e=>{filter=e.target.value;teacherTable();};
  document.querySelector("#csv").onclick=exportCsv;
  teacherTable();teacherDetail();
}
function teacherTable(){
  const rows=teacher.attempts.filter(a=>!filter||a.letter===filter);
  document.querySelector("#attempts").innerHTML=rows.length?`<table><thead><tr><th>Ученик</th><th>Класс</th><th>Статус</th><th>Последнее действие</th><th>Уходы</th><th>Балл</th><th></th></tr></thead><tbody>
    ${rows.map(a=>`<tr><td>${safe(a.name)}</td><td>6${a.letter}</td><td><span class="pill ${a.stage!=="done"&&status(a)!=="Нет связи"?"live":""}">${status(a)}</span></td><td>${safe(a.activity)}</td><td>${a.flags}</td><td>${total(a)??"—"}</td><td><button class="quiet" data-detail="${safe(a.token)}">Открыть</button></td></tr>`).join("")}</tbody></table>`:"<p>Здесь появятся попытки учеников.</p>";
  app.querySelectorAll("[data-detail]").forEach(b=>b.onclick=()=>{
    selectedTeacher=b.dataset.detail;teacherDetail();
    document.querySelector("#detail").scrollIntoView({behavior:"smooth"});
  });
}
function teacherDetail(){
  const a=teacher.attempts.find(item=>item.token===selectedTeacher);
  const panel=document.querySelector("#detail");
  if(!a){panel.innerHTML="";return;}
  const remaining=a.questions.filter((q,i)=>full(q,a.answers[i])).length;
  panel.innerHTML=`<section class="card actions"><div class="guide"><div><span class="pill">${status(a)}</span><h2>${safe(a.name)} · 6${a.letter}</h2></div><button class="quiet" id="detail-svg">Скачать SVG</button></div>
    <p>Теория: ${a.theory===null?"заполнено "+remaining+" из 8":"<strong>"+a.theory+" / 8</strong>"} · Уходы со вкладки: ${a.flags}</p>
    ${image(a.drawing)}
    <div id="live-detail"><p class="small muted">В рисунке ${a.drawing.length} объектов.</p>
    <details class="attempt-history"><summary>Последние изменения рисунка</summary><ul>${a.edits.slice(-14).reverse().map(event=>`<li>${safe(event?.activity)}</li>`).join("")||"<li>Изменений пока нет</li>"}</ul></details></div>
    ${a.stage==="done"?`<form id="grade"><h3>Практика · 12 баллов</h3><p class="muted small">0 баллов — условие критерия не выполнено. Выставьте балл по каждому критерию.</p>
      ${teacher.rubric.map(([title,descriptor],i)=>`<label class="rubric-row"><span><strong>${safe(title)}</strong><br><span class="small muted">${safe(descriptor)}</span></span><select name="score" required>${a.rubric?"":'<option value="">—</option>'}${[0,1,2].map(n=>`<option ${a.rubric?.[i]===n?"selected":""}>${n}</option>`).join("")}</select></label>`).join("")}
      <button>Опубликовать балл ученику</button><span id="grade-status" role="status"></span></form>`:""}<p id="error" class="error" role="alert"></p>
    </section>`;
  document.querySelector("#detail-svg").onclick=()=>exportSvg(teacher.attempts.find(item=>item.token===selectedTeacher).drawing);
  const form=document.querySelector("#grade");
  if(form)form.onsubmit=async e=>{
    e.preventDefault();
    const button=e.submitter;button.disabled=true;
    try{
      teacher=await api("grade",{key,token:a.token,scores:new FormData(form).getAll("score").map(Number)});
      teacherTable();
      document.querySelector("#grade-status").textContent=" ✓ Балл сохранён";
    }catch(err){error(err.message);}finally{button.disabled=false;}
  };
}
function exportCsv(){
  const quote=value=>{
    let str=String(value??"");
    if(/^[=+\-@\t\r\n]/.test(str))str="'"+str;
    return '"'+str.replaceAll('"','""')+'"';
  };
  const rows=[["Имя","Класс","Статус","Теория / 8","Практика / 12","Итого / 20","Уходы"]];
  teacher.attempts.filter(a=>!filter||a.letter===filter).forEach(a=>{
    const sum=total(a);
    rows.push([a.name,"6"+a.letter,status(a),a.theory,sum===null?"":sum-a.theory,sum,a.flags]);
  });
  download("sor-results.csv","\uFEFF"+rows.map(r=>r.map(quote).join(";")).join("\r\n"),"text/csv;charset=utf-8");
}
mode.onclick=()=>{
  if(view==="teacher"){teacher=null;key="";selectedTeacher="";sync.textContent="";entry();}
  else teacherLogin();
};
setInterval(async ()=>{
  if(view==="student"&&student?.stage==="done"&&!document.hidden)return refreshResult();
  if(view!=="teacher"||!teacher||document.hidden)return;
  try{
    const old=teacher.attempts.find(a=>a.token===selectedTeacher);
    const fresh=await api("teacher",{key});
    if(view!=="teacher"||!teacher)return;
    teacher=fresh;teacherTable();
    const next=teacher.attempts.find(a=>a.token===selectedTeacher);
    if(next && (next.stage!=="done" || old?.stage!==next.stage))teacherDetail();
  }catch(e){sync.textContent=e.message;}
},4000);

async function init(){
  const token=localStorage.getItem("sor-attempt");
  if(!token)return entry();
  try{student=await api("resume",{token});renderStudent();}
  catch(e){app.innerHTML='<section class="card narrow"><h1>Не удалось открыть работу</h1><p id="error" class="error"></p><button id="retry">Повторить</button></section>';error(e.message);document.querySelector("#retry").onclick=init;}
}
init();
