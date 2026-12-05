const main = document.querySelector('main');
const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = id => document.getElementById(id);
const money = value => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value);
const hero = (name,title,description) => `<section class="hero"><div class="kicker">${name}</div><h1>${title}</h1><p>${description}</p></section>`;
const panel = (title,content) => `<section class="panel"><h2>${title}</h2>${content}</section>`;
const status = '<p id="status" class="status" role="status"></p>';
const stats = pairs => '<div class="stats">'+pairs.map(([name,value])=>`<div class="stat"><small>${name}</small><strong>${value}</strong></div>`).join('')+'</div>';
const table = (headers,rows) => `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const cells = values => values.map(v=>`<td>${v}</td>`).join('');
async function api(path, input) {
  const result = await fetch(path,input===undefined?{}:{ method:'POST', body:input instanceof Blob?input:JSON.stringify(input), headers:{'Content-Type':input instanceof Blob?'application/octet-stream':'application/json'} });
  const data = await result.json();
  if (!result.ok) throw new Error(data.error);
  return data;
}
async function action(button, message, fn) {
  button.disabled=true;
  $('status').classList.remove('error');
  $('status').textContent=message;
  try { $('status').textContent=await fn(); }
  catch(error) { $('status').textContent=error.message; $('status').classList.add('error'); }
  finally { button.disabled=false; }
}
function download(name,data,type) {
  const url=URL.createObjectURL(new Blob([data],{type}));
  const link=document.createElement('a'); link.href=url; link.download=name; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function drawingPage() {
  main.innerHTML=hero('Spatial engineering','Drawing interpretation & optimisation','Read panel dimensions and keep-outs, then compare component layouts for design review.')+
    '<div class="grid">'+panel('Drawing input',`
      <p class="sub">Upload a cropped panel PNG with a PANEL width × height annotation in millimetres and solid red keep-outs.</p>
      <label class="control">Drawing image<input id="file" type="file" accept="image/png"></label>
      <img class="preview" id="preview" src="/drawing/sample.png" alt="Input panel drawing">
      <div class="row"><label class="control">Components<input id="count" type="number" min="1" max="8" value="4"></label><label class="control">Budget (USD)<input id="budget" type="number" min="1" value="550"></label></div>
      <div class="row"><button id="run" class="primary">Optimise placement</button><button class="secondary" id="sample">Use sample</button></div>${status}`)+
    panel('Validated placements','<div id="result"><p class="sub">Run the optimiser to rank feasible layouts by coverage and cost.</p></div>')+'</div>';
  let previewUrl;
  $('file').onchange=()=>{ if(previewUrl) URL.revokeObjectURL(previewUrl); previewUrl=$('file').files[0]?URL.createObjectURL($('file').files[0]):null; $('preview').src=previewUrl||'/drawing/sample.png'; };
  $('sample').onclick=()=>{ $('file').value=''; $('file').onchange(); $('count').value=4; $('budget').value=550; };
  $('run').onclick=()=>action($('run'),'Reading drawing and evolving layouts…',async()=>{
    const source=$('file').files[0]||await (await fetch('/drawing/sample.png')).blob();
    const result=await api('/api/drawing?'+new URLSearchParams({count:$('count').value,budget:$('budget').value}),source);
    const { drawing:{width:w,height:h,obstacles}, ranked, text }=result;
    const render=index=>{
      const best=ranked[index];
      $('result').innerHTML=best?stats([['Coverage',best.coverage+'%'],['Estimated cost',money(best.cost)],['Keep-outs',obstacles.length]])+
        `<svg class="layout" viewBox="-12 -12 ${w+24} ${h+24}" role="img" aria-label="Validated component placement">
        <rect width="${w}" height="${h}" fill="#e6f4f3" stroke="#799da0" stroke-width="2"/>
        ${best.points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${Math.min(w,h)*.32}" fill="#46a8a1" fill-opacity=".10"/><circle cx="${x}" cy="${y}" r="13" fill="#08776e"/><text x="${x}" y="${y+4}" text-anchor="middle" fill="white" font-size="12">${i+1}</text>`).join('')}
        ${obstacles.map(([x,y,r,b])=>`<rect x="${x}" y="${y}" width="${r-x}" height="${b-y}" fill="#efa3a0" stroke="#aa3936"/>`).join('')}
        </svg>`+table(['Rank','Coverage','Cost','Check'],ranked.map((item,i)=>`<tr class="${i===index?'chosen':''}">${cells([`<button data-rank="${i}" aria-label="Show rank ${i+1}">${i+1}</button>`,item.coverage+'%',money(item.cost),'Passed'])}</tr>`)):
        '<p class="sub">No feasible layout found within the search and budget.</p>';
      $('result').insertAdjacentHTML('beforeend',`<details><summary>OCR and validation criteria</summary><pre>${escape(text)}\nPanel ${w} × ${h} mm · 15 mm clearance · 40 mm spacing</pre></details><div class="row"><button id="export" class="secondary">Export results</button></div>`);
      document.querySelectorAll('[data-rank]').forEach(button=>button.onclick=()=>render(Number(button.dataset.rank)));
      $('export').onclick=()=>download('placements.json',JSON.stringify(result,null,2),'application/json');
    };
    render(0);
    return `${w} × ${h} mm · ${ranked.length} feasible layouts ranked.`;
  });
}
drawingPage();
