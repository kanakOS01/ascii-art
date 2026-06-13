// Optional worker for heavy conversions (not wired by default).
self.addEventListener('message', (e)=>{
  const {imageData, cols, rows, mode, channel, density} = e.data;
  const data = imageData.data;
  const D = density || '@%#*+=-:. ';
  let text='';
  for(let y=0;y<rows;y++){
    for(let x=0;x<cols;x++){
      const i = (y*cols + x)*4;
      let r = data[i], g = data[i+1], b = data[i+2];
      if(channel==='r'){g=0;b=0}
      if(channel==='g'){r=0;b=0}
      if(channel==='b'){r=0;g=0}
      const lum = 0.2126*r + 0.7152*g + 0.0722*b;
      const idx = Math.min(D.length-1, Math.floor((lum/255)*(D.length-1)));
      const ch = D[idx];
      text += ch;
    }
    text += '\n';
  }
  self.postMessage({text});
});
