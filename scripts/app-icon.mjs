import { deflateSync } from 'node:zlib';

function chunk(tag, data) {
  const name = Buffer.from(tag);
  let crc = -1;
  for (const byte of Buffer.concat([name, data])) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  const header = Buffer.alloc(4);
  const footer = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  footer.writeUInt32BE((~crc) >>> 0);
  return Buffer.concat([header, name, data, footer]);
}

export function icon(size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  const stride = 4 * size + 1;
  const pixels = Buffer.alloc(size * stride);
  const edgeCoverage = distance => Math.max(0, Math.min(1, distance * size + .5));

  const craters=[[-.12,-.16,.071],[.1,-.05,.065],[-.17,.085,.047],[.13,.14,.088],[-.022,.19,.042],[.03,-.21,.045],[.235,.035,.038]];
  const bound=value=>Math.max(0, Math.min(1,value));
  for (let y=0;y<size;y++) {
    for(let x=0;x<size;x++) {
      const px=(x+.5)/size-.5,py=(y+.5)/size-.455;
      const cloud=Math.sin(px*54)*Math.sin(py*64)*.009;
      const r=Math.hypot(px,py);
      const stone=edgeCoverage(.34+cloud-r);
      const shadow=bound(1-Math.hypot(px-.012,(py-.32)*2.7)/.36)**2*.38;
      const z=Math.sqrt(Math.max(0,.34**2-r**2));
      let shade=49+(-px*.43-py*.65+z*.44)*95;
      shade+=Math.sin(px*151+py*83)*Math.cos(py*129-px*42)*5;
      for(const [cx,cy,radius] of craters){
        const d=Math.hypot(px-cx,py-cy)/radius;
        if(d>1.17)continue;
        shade-=Math.max(0,1-d*d)*23;
        if(d>.64)shade+=Math.max(0,1-Math.abs(d-.91)*4)*((py-cy)*75+(px-cx)*60);
      }
      const gray=Math.round(Math.max(13,Math.min(96,shade)));
      pixels.set([gray,gray+1,gray+3,Math.round(255*Math.max(stone,shadow))],y*stride+1+x*4);
    }
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}
