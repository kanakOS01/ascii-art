// Minimal client-side ASCII converter
const fileInput = document.getElementById('fileInput');
const reupload = document.getElementById('reupload');
const resultPre = document.getElementById('result');
const hiddenCanvas = document.getElementById('hiddenCanvas');
const modeSel = document.getElementById('mode');
const resolution = document.getElementById('resolution');
const ditherCheckbox = document.getElementById('dither');
const downloadPngBtn = document.getElementById('downloadPng');
const copyImageBtn = document.getElementById('copyImage');

let currentImage = null;
let lastAscii = {text:'', html:'', cols:0, rows:0, colors:[], chars:[]};

const DENSITY = "@%#*+=-:. "; // dark->light

fileInput.addEventListener('change', async (e)=>{
  const f = e.target.files && e.target.files[0];
  if(!f) return;
  await loadImageFromFile(f);
  autoConvert();
});
reupload.addEventListener('click', ()=>fileInput.click());
resolution.addEventListener('input', ()=>debounce(autoConvert,200)());
ditherCheckbox.addEventListener('change', ()=>autoConvert());
modeSel.addEventListener('change', ()=>autoConvert());


copyImageBtn.addEventListener('click', async ()=>{
  try{
    const canvas = await renderAsciiToCanvas(lastAscii);
    if(!canvas) throw new Error('No image');
    const png = await cToBlob(canvas);
    const item = new ClipboardItem({'image/png': png});
    await navigator.clipboard.write([item]);
    showSuccess(copyImageBtn, 'Copied');
    flash('Image copied to clipboard');
  }catch(e){alert('Copy image failed: '+e)}
});

downloadPngBtn.addEventListener('click', async ()=>{
  try{
    const canvas = await renderAsciiToCanvas(lastAscii);
    if(!canvas) return alert('Nothing to download');
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a'); a.href = url; a.download = 'ascii.png'; a.click();
    showSuccess(downloadPngBtn, 'Downloaded');
  }catch(e){alert('Download failed: '+e)}
});

async function loadImageFromFile(file){
  return new Promise((res,rej)=>{
    const img = new Image();
    img.onload = ()=>{ currentImage = img; res(); };
    img.onerror = rej;
    img.src = URL.createObjectURL(file);
  });
}

function autoConvert(){
  if(!currentImage) return flash('No image loaded');
  const cols = parseInt(resolution.value,10) || 100;
  const mode = modeSel.value;
  const dither = !!ditherCheckbox.checked;
  const out = convertImageToAscii(currentImage, cols, mode, dither);
  lastAscii = out;
  resultPre.innerHTML = out.html || escapeHtml(out.text);
  ensurePreviewFits(out);
}

function convertImageToAscii(img, cols, mode='bw', dither=false){
  const aspectComp = 1; // preserve image aspect ratio by default
  const rows = Math.max(1, Math.round(cols * img.height / img.width * aspectComp));
  hiddenCanvas.width = cols; hiddenCanvas.height = rows;
  const ctx = hiddenCanvas.getContext('2d');
  ctx.drawImage(img, 0, 0, cols, rows);
  const imageData = ctx.getImageData(0,0,cols,rows);
  const data = imageData.data;

  // prepare luminance array for optional dithering
  const N = DENSITY.length;
  const lum = new Float32Array(cols*rows);
  const colors = new Array(cols*rows);

  for(let y=0;y<rows;y++){
    for(let x=0;x<cols;x++){
      const i = (y*cols + x)*4;
      const r = data[i], g = data[i+1], b = data[i+2];
      const l = 0.2126*r + 0.7152*g + 0.0722*b;
      lum[y*cols + x] = l;
      colors[y*cols + x] = `rgb(${r},${g},${b})`;
    }
  }

  if(dither){
    // Floyd–Steinberg error diffusion on luminance
    for(let y=0;y<rows;y++){
      for(let x=0;x<cols;x++){
        const idx = y*cols + x;
        const old = lum[idx];
        const q = Math.round((old/255)*(N-1));
        const newv = (q/(N-1))*255;
        const err = old - newv;
        lum[idx] = newv;
        if(x+1 < cols) lum[idx+1] += err * 7/16;
        if(x-1 >=0 && y+1<rows) lum[idx+cols-1] += err * 3/16;
        if(y+1<rows) lum[idx+cols] += err * 5/16;
        if(x+1<cols && y+1<rows) lum[idx+cols+1] += err * 1/16;
      }
    }
  }

  let text = '';
  let html = '';
  const chars = new Array(cols*rows);

  for(let y=0;y<rows;y++){
    for(let x=0;x<cols;x++){
      const pos = y*cols + x;
      const l = lum[pos];
      const index = Math.min(N-1, Math.max(0, Math.floor((l/255)*(N-1))));
      const ch = DENSITY[index];
      chars[pos] = ch;
      text += ch;
      if(mode==='color'){
        html += `<span style="color:${colors[pos]}">${escapeHtml(ch)}</span>`;
      } else {
        html += escapeHtml(ch);
      }
    }
    text += '\n';
    html += '<br/>';
  }

  return {text, html, cols, rows, colors, chars, imgWidth: img.width, imgHeight: img.height};
}

function escapeHtml(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

function debounce(fn,ms){let t; return ()=>{clearTimeout(t); t=setTimeout(fn,ms)}}

function flash(msg){console.log(msg)}

function showSuccess(btn, message, timeout=1400){
  try{
    const toast = document.getElementById('toast');
    if(toast){ toast.textContent = message; toast.style.display='block'; }
    const orig = btn && btn.textContent;
    if(btn){ btn.classList.add('success'); btn.textContent = message; }
    setTimeout(()=>{
      if(toast){ toast.style.display='none' }
      if(btn){ btn.classList.remove('success'); if(orig) btn.textContent = orig }
    }, timeout);
  }catch(e){console.log('showSuccess error',e)}
}

function ensurePreviewFits(asciiObj){
  try{
    if(!asciiObj || !asciiObj.chars) return;
    const previewWrap = document.getElementById('previewWrap');
    const cols = asciiObj.cols, rows = asciiObj.rows;
    // measure char size using computed preview font
    const cs = window.getComputedStyle(resultPre);
    const fontFamily = cs.fontFamily || 'Courier New, monospace';
    const fontSize = parseFloat(cs.fontSize) || 8;
    const tmp = document.createElement('canvas');
    const ctx = tmp.getContext('2d');
    ctx.font = `${fontSize}px ${fontFamily}`;
    const charW = Math.ceil(ctx.measureText('M').width || fontSize);
    let lineHeight = cs.lineHeight;
    let charH = fontSize;
    if(lineHeight && lineHeight !== 'normal'){
      charH = parseFloat(lineHeight);
      if(isNaN(charH)) charH = Math.ceil(fontSize * 1.05);
    } else { charH = Math.ceil(fontSize * 1.05); }

    const requiredW = cols * charW;
    const requiredH = rows * charH;
    const wrapW = previewWrap.clientWidth;
    const wrapH = previewWrap.clientHeight;
    if(requiredW > wrapW || requiredH > wrapH){
      // expand to almost full viewport
      previewWrap.style.maxWidth = 'calc(100vw - 48px)';
      previewWrap.style.maxHeight = 'calc(100vh - 120px)';
    } else {
      previewWrap.style.maxWidth = '';
      previewWrap.style.maxHeight = '';
    }
  }catch(e){console.log('ensurePreviewFits error',e)}
}

async function renderAsciiToCanvas(asciiObj){
  if(!asciiObj || !asciiObj.chars) return null;
  const cols = asciiObj.cols; const rows = asciiObj.rows;
  const cs = window.getComputedStyle(resultPre);
  const fontFamily = cs.fontFamily || 'Courier New, monospace';
  const fontSize = parseFloat(cs.fontSize) || 10;
  // compute line height (px)
  let lineHeight = cs.lineHeight;
  let charH = fontSize;
  if(lineHeight && lineHeight !== 'normal'){
    charH = parseFloat(lineHeight);
    if(isNaN(charH)) charH = Math.ceil(fontSize * 1.05);
  } else {
    charH = Math.ceil(fontSize * 1.05);
  }

  // measure char width
  const tmp = document.createElement('canvas');
  const tctx = tmp.getContext('2d');
  tctx.font = `${fontSize}px ${fontFamily}`;
  const charW = Math.ceil(tctx.measureText('M').width || fontSize);

  // scale canvas for higher DPI so exported image is larger/crisper
  const scale = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = Math.max(1, Math.floor(cols * charW * scale));
  canvas.height = Math.max(1, Math.floor(rows * charH * scale));
  ctx.scale(scale, scale);

  // background
  ctx.fillStyle = '#000'; ctx.fillRect(0,0,canvas.width/scale,canvas.height/scale);
  ctx.textBaseline = 'top'; ctx.font = `${fontSize}px ${fontFamily}`;

  // draw each char using chars/colors arrays
  for(let y=0;y<rows;y++){
    for(let x=0;x<cols;x++){
      const pos = y*cols + x;
      const ch = asciiObj.chars[pos] || ' ';
      const col = (asciiObj.colors && asciiObj.colors[pos]) ? asciiObj.colors[pos] : '#e6faff';
      ctx.fillStyle = (asciiObj.html && asciiObj.html.indexOf('span')>-1) ? col : '#e6faff';
      ctx.fillText(ch, x*charW, y*charH);
    }
  }
  return canvas;
}

function getComputedColorFromNode(node){
  const s = node.getAttribute('style')||'';
  const m = s.match(/color:\s*rgb\((\d+),(\d+),(\d+)\)/i);
  if(m){ return `rgb(${m[1]},${m[2]},${m[3]})` }
  return '#eee';
}

function cToBlob(canvas){ return new Promise(res=>canvas.toBlob(b=>res(b),'image/png')) }

// init: small instruction text
resultPre.textContent = 'Upload an image to begin.';

