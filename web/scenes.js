function paintStreet(ctx, place, width, height) {
  let state = 2166136261;
  for (const c of place.normalize("NFKC").toLowerCase()) state = Math.imul(state ^ c.codePointAt(0),16777619);
  const random = () => ((state = (Math.imul(state,1664525)+1013904223) >>> 0) / 4294967296);
  const palettes = [
    {sky:["#213856","#e3a479"],walls:["#2f4050","#6b5660","#af7161","#baa48e"],road:"#4f535e",light:"#ffd194",deep:"#1b2a36",name:"Evening avenue"},
    {sky:["#597688","#f0c898"],walls:["#465755","#867a60","#c39777","#e1bda1"],road:"#77766d",light:"#ffe0a3",deep:"#263c3d",name:"Sunlit avenue"},
    {sky:["#465068","#a28489"],walls:["#3d3e50","#715560","#866577","#b99491"],road:"#525063",light:"#f2b58c",deep:"#262532",name:"Overcast crossroads"},
    {sky:["#286073","#e4bd8e"],walls:["#385359","#668078","#a87960","#d5a286"],road:"#526867",light:"#ffe3a0",deep:"#17383a",name:"Late-afternoon avenue"}
  ];
  const palette = palettes[Math.floor(random()*palettes.length)];
  const {sky,walls,road,light,deep} = palette;
  const vanishing = 425 + random()*110, horizon = 235 + random()*37;
  ctx.save();
  ctx.scale(width/960,height/540);
  const polygon = (points,color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fill();
  };
  const skyGradient=ctx.createLinearGradient(0,0,0,430);
  skyGradient.addColorStop(0,sky[0]); skyGradient.addColorStop(1,sky[1]);
  ctx.fillStyle=skyGradient;ctx.fillRect(0,0,960,540);
  ctx.fillStyle=light;ctx.globalAlpha=.68;
  ctx.beginPath();ctx.arc(vanishing+65,143+random()*60,24,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
  for (let i=0;i<34;i++) {
    const x=365+random()*236, h=13+random()*60;
    ctx.fillStyle=walls[i%walls.length];ctx.fillRect(x,horizon-h,7+random()*14,h+20);
  }
  polygon([[0,540],[960,540],[vanishing+10,horizon],[vanishing-10,horizon]],road);
  for (let i=0;i<7;i++) {
    const x1=vanishing+(i-3)*98, x2=x1+30;
    polygon([[x1,540],[x2,540],[vanishing+(i-3)*3+5,horizon+8],[vanishing+(i-3)*3+3,horizon+8]],i%2 ? "#ffffff15" : "#17232b3a");
  }
  for (let i=0;i<40;i++) {
    const depth=random()**1.8,y=horizon+(540-horizon)*depth;
    ctx.fillStyle=i%2 ? "#ffffff18" : "#16222535";
    ctx.fillRect(vanishing+(random()-.5)*730*depth,y,12+130*depth*random(),1+depth*3);
  }
  for (const side of [-1,1]) {
    const edge = side < 0 ? -95 : 1055;
    const curb = side < 0 ? 160 : 810;
    polygon([[edge,540],[curb,540],[vanishing+side*11,horizon+12],[vanishing+side*41,horizon-33]],"#3a4848");
    polygon([[curb,540],[curb+side*13,540],[vanishing+side*11,horizon+12]],"#ddd1ac8a");
    for (let i=7;i>=0;i--) {
      const t=(i+.48)/8.5, next=(i+1.54)/8.5;
      const left=vanishing+(edge-vanishing)*t, right=vanishing+(edge-vanishing)*next;
      const roofA=horizon-(216+random()*125)*t, roofB=horizon-(245+random()*180)*next;
      const footA=horizon+203*t, footB=horizon+203*next;
      polygon([[left,roofA],[right,roofB],[right,footB],[left,footA]],walls[(i+Math.floor(random()*4))%4]);
      polygon([[left,roofA],[right,roofB],[right,roofB+8*next],[left,roofA+8*t]],deep);
      for (let column=0;column<3;column++) {
        const a=.12+column*.28,b=a+.16;
        for(let row=0;row<4;row++) {
          const top=.19+row*.18,bottom=top+(row===3?.17:.101);
          const point=(u,v)=>[left+(right-left)*u,(1-u)*(roofA+(footA-roofA)*v)+u*(roofB+(footB-roofB)*v)];
          polygon([point(a,top),point(b,top),point(b,bottom),point(a,bottom)],random()>.62 ? light : deep);
          polygon([point(a,top),point(b,top),point(b,top+.018),point(a,top+.018)],"#00000035");
          polygon([point(a,top),point(a+.013,top),point(a+.013,bottom),point(a,bottom)],"#ffffff25");
        }
      }
      if(i===3 || i===5) {
        const x=(left+right)/2, y=(footA+footB)/2-62*t;
        polygon([[x-39*t,y],[x+44*t,y-12*t],[x+42*t,y+13*t],[x-48*t,y+20*t]],side<0?"#a14f43":"#355f58");
        for(let j=0;j<5;j++) ctx.fillRect(x-40*t+j*16*t,y+13*t,4*t,3);
      }
    }
    const x=side<0?174:788;
    ctx.strokeStyle=deep;ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(x,452);ctx.lineTo(x,192);ctx.quadraticCurveTo(x,170,x-side*21,178);ctx.stroke();
    const glow=ctx.createRadialGradient(x-side*21,183,1,x-side*21,183,45);
    glow.addColorStop(0,light+"bb");glow.addColorStop(1,light+"00");
    ctx.fillStyle=glow;ctx.fillRect(x-side*21-45,138,90,90);
    ctx.fillStyle=light;ctx.fillRect(x-side*21-8,178,16,8);
  }
  for (let i=0;i<6;i++) {
    const x=302+i*49;
    polygon([[x,475],[x+30,475],[x+42,466],[x+14,466]],"#f1dbb257");
  }
  for (let i=0;i<5200;i++) {
    const x=random()*960,y=random()*540;
    ctx.fillStyle=i%2?"#ffffff0d":"#00000010";ctx.fillRect(x,y,1.5+random()*3,1);
  }
  ctx.restore();
  return {title:palette.name,light:"Illustrated street · Moving cyclist",riderY:.77};
}

function paintRider(ctx,x,y,scale,spokeAngle) {
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
  ctx.strokeStyle="#15232c";ctx.fillStyle="#15232c";
  ctx.lineWidth=4;ctx.lineCap="round";ctx.lineJoin="round";
  ctx.beginPath();ctx.ellipse(0,3,51,6,0,0,Math.PI*2);ctx.fill();
  for(const wheel of [-30,30]) {
    ctx.beginPath();ctx.arc(wheel,-15,17,0,Math.PI*2);ctx.stroke();
    ctx.save();ctx.lineWidth=1.2;ctx.strokeStyle="#dccbb3";
    for(let i=0;i<3;i++) {const a=spokeAngle+i*Math.PI/3;ctx.beginPath();ctx.moveTo(wheel+Math.cos(a)*14,-15+Math.sin(a)*14);ctx.lineTo(wheel-Math.cos(a)*14,-15-Math.sin(a)*14);ctx.stroke();}
    ctx.restore();
  }
  function line(points,color,w) {
    ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(...points[0]);
    for(const point of points.slice(1)) ctx.lineTo(...point);ctx.stroke();
  }
  line([[-30,-15],[-10,-36],[8,-14],[-30,-15]],"#ebad72",3);
  line([[8,-14],[22,-41],[30,-15]],"#ebad72",3);
  line([[-13,-38],[-3,-37]],"#162430",4);
  line([[20,-42],[27,-44]],"#162430",4);
  line([[-11,-37],[4,-25-Math.sin(spokeAngle)*4],[6,-15]],"#222e43",8);
  line([[-11,-38],[-4,-64],[9,-73]],"#dd805b",13);
  line([[5,-65],[17,-56],[24,-43]],"#dd805b",6);
  ctx.fillStyle="#dab093";ctx.beginPath();ctx.arc(13,-78,7,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#273946";ctx.beginPath();ctx.ellipse(13,-82,9,5,.14,Math.PI,2*Math.PI);ctx.fill();
  ctx.restore();
}

function paintWalker(ctx,x,y,scale,phase) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  const stride=Math.sin(phase)*12;
  ctx.lineCap="round";
  ctx.fillStyle="#18282d60";
  ctx.beginPath();ctx.ellipse(0,2,28,4,0,0,Math.PI*2);ctx.fill();
  const limb=(x1,y1,x2,y2,color,width)=>{
    ctx.strokeStyle=color;ctx.lineWidth=width;
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  };
  limb(0,-36,stride,-4,"#353149",8);
  limb(1,-36,-stride,-3,"#4f4d62",8);
  limb(stride,-3,stride+7,-2,"#1e2932",5);
  limb(-stride,-2,-stride+7,-2,"#1e2932",5);
  limb(0,-37,4,-67,"#eb995f",18);
  limb(2,-62,stride*.65+6,-43,"#c77f52",7);
  ctx.fillStyle="#d9ab83";
  ctx.beginPath();ctx.arc(7,-77,8,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#353149";ctx.beginPath();ctx.ellipse(6,-81,8,4,0,Math.PI,2*Math.PI);ctx.fill();
  ctx.restore();
}

// Trace the taxi from the original photograph so the body and wheels move together.
function makeTaxiSprite(canvas,photo) {
  const ctx=canvas.getContext("2d");
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.save();
  ctx.scale(canvas.width/1152,canvas.height/648);
  const silhouette=new Path2D(
    "M149 425 Q151 416 157 405 L162 374 Q158 366 173 362 L213 351 "+
    "Q258 331 301 313 Q342 300 388 297 L449 295 L456 277 L466 276 "+
    "L475 297 Q518 298 554 313 L639 351 Q655 360 680 364 "+
    "L749 376 Q789 383 810 408 L818 421 L826 430 L827 451 L818 453 "+
    "Q823 462 816 467 L817 481 Q804 491 737 492 "+
    "Q732 511 709 515 Q686 520 666 510 Q651 502 644 487 "+
    "L330 487 Q322 505 305 511 Q283 519 261 511 Q242 503 234 482 "+
    "L177 480 Q157 477 151 466 L147 445 Z"
  );
  ctx.clip(silhouette);
  ctx.drawImage(photo,0,0,1152,648);
  ctx.restore();
}

const taxiTrack={speed:.076,width:1560,start:350,sourceCenter:404};
function taxiX(clock) {
  const leadOut=300;
  return ((clock-1600)*taxiTrack.speed+taxiTrack.start+leadOut)%taxiTrack.width-leadOut;
}

function paintTaxi(ctx,sprite,exposureLayer,clock,shutter) {
  const shift=taxiX(clock)-taxiTrack.sourceCenter;
  const ground=490/648*sprite.height;
  ctx.save();
  ctx.translate(shift+taxiTrack.sourceCenter,ground);
  ctx.scale(.95,.055);
  const shadow=ctx.createRadialGradient(0,0,120,0,0,285);
  shadow.addColorStop(0,"#05070a88");shadow.addColorStop(1,"#05070a00");
  ctx.fillStyle=shadow;ctx.fillRect(-285,-285,570,570);
  ctx.restore();

  const trail=Math.min(43,shutter*taxiTrack.speed*1700);
  const samples=trail>1.1?Math.min(13,Math.ceil(trail/2)+1):1;
  if(samples===1){ctx.drawImage(sprite,shift,0);return;}
  const smear=exposureLayer.getContext("2d");
  smear.clearRect(0,0,sprite.width,sprite.height);
  smear.save();
  smear.globalCompositeOperation="lighter";
  smear.globalAlpha=1/samples;
  for(let i=0;i<samples;i++)smear.drawImage(sprite,shift-i*trail/(samples-1),0);
  smear.restore();
  ctx.drawImage(exposureLayer,0,0);
}
