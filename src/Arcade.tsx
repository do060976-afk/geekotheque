import {useEffect,useRef,useState,type CSSProperties,type PointerEvent as ReactPointerEvent} from 'react';

type GameId='snake'|'pong'|'breakout'|'invaders'|'simon';
type Point={x:number;y:number};
type GameStatus='ready'|'playing'|'paused'|'over';
type Brick={x:number;y:number;alive:boolean};
type Invader={x:number;y:number;alive:boolean};
type Model={
  score:number;aiScore:number;lives:number;won:boolean;
  snake:Point[];direction:Point;nextDirection:Point|null;food:Point|null;snakeClock:number;
  ballX:number;ballY:number;ballVX:number;ballVY:number;paddleX:number;aiX:number;
  bricks:Brick[];bullets:Point[];enemyBullets:Point[];invaders:Invader[];invaderDirection:number;playerX:number;fireClock:number;enemyFireClock:number;
};
const W=360;
const BEST_PREFIX='geekotheque-arcade-best-';
const GAMES:{id:GameId;title:string;icon:string;description:string;controls:string}[]=[
  {id:'snake',title:'Snake',icon:'🐍',description:'Grandis sans toucher les murs ni ta queue.',controls:'Balaye le plateau ou utilise les flèches.'},
  {id:'pong',title:'Pong',icon:'🏓',description:'Renvoie la balle face à l’ordinateur.',controls:'Glisse sur le plateau ou maintiens ← / →.'},
  {id:'breakout',title:'Casse-briques',icon:'🧱',description:'Détruis les briques et garde la balle en jeu.',controls:'Déplace la raquette au doigt ou avec ← / →.'},
  {id:'invaders',title:'Space Invaders',icon:'👾',description:'Défends la planète contre la vague pixelisée.',controls:'← / → pour bouger, FEU pour tirer.'},
  {id:'simon',title:'Simon',icon:'🟢',description:'Observe la séquence, puis reproduis-la.',controls:'Tape les couleurs dans le bon ordre.'}
];
function loadBest(id:GameId){try{return Number(localStorage.getItem(BEST_PREFIX+id))||0}catch{return 0}}
function saveBest(id:GameId,value:number){try{localStorage.setItem(BEST_PREFIX+id,String(value))}catch{}}
function makeFood(snake:Point[]):Point|null{const free:Point[]=[];for(let y=0;y<20;y++)for(let x=0;x<20;x++)if(!snake.some(part=>part.x===x&&part.y===y))free.push({x,y});return free.length?free[Math.floor(Math.random()*free.length)]:null}
function createModel(game:Exclude<GameId,'simon'>):Model{
  const snake=[{x:9,y:10},{x:8,y:10},{x:7,y:10}];
  const bricks:Brick[]=[];for(let row=0;row<5;row++)for(let col=0;col<8;col++)bricks.push({x:16+col*41,y:74+row*24,alive:true});
  const invaders:Invader[]=[];for(let row=0;row<4;row++)for(let col=0;col<7;col++)invaders.push({x:38+col*44,y:65+row*34,alive:true});
  return{score:0,aiScore:0,lives:3,won:false,snake,direction:{x:1,y:0},nextDirection:null,food:makeFood(snake),snakeClock:0,ballX:W/2,ballY:250,ballVX:155,ballVY:220,paddleX:W/2,aiX:W/2,bricks,bullets:[],enemyBullets:[],invaders,invaderDirection:1,playerX:W/2,fireClock:0,enemyFireClock:700};
}
function roundRect(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,color:string){ctx.fillStyle=color;ctx.beginPath();if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);ctx.fill()}

function CanvasGame({game,onBack}:{game:Exclude<GameId,'simon'>;onBack:()=>void}){
  const canvasRef=useRef<HTMLCanvasElement|null>(null);
  const modelRef=useRef<Model>(createModel(game));
  const statusRef=useRef<GameStatus>('ready');
  const keysRef=useRef(new Set<string>());
  const swipeRef=useRef<Point|null>(null);
  const [status,setStatus]=useState<GameStatus>('ready');
  const [score,setScore]=useState(0);
  const [aiScore,setAiScore]=useState(0);
  const [best,setBest]=useState(()=>loadBest(game));
  const [lives,setLives]=useState(3);
  const width=W;
  const height=game==='snake'?360:520;
  function changeStatus(value:GameStatus){statusRef.current=value;setStatus(value)}
  function recordScore(value:number){const m=modelRef.current;m.score=value;setScore(value);const previous=loadBest(game);if(value>previous){saveBest(game,value);setBest(value)}}
  function startGame(){modelRef.current=createModel(game);setScore(0);setAiScore(0);setLives(3);keysRef.current.clear();changeStatus('playing')}
  function pauseGame(){if(statusRef.current==='playing')changeStatus('paused');else if(statusRef.current==='paused')changeStatus('playing')}
  function setSnakeDirection(direction:Point){if(game!=='snake')return;const model=modelRef.current;const current=model.nextDirection||model.direction;if(direction.x===-current.x&&direction.y===-current.y)return;if(direction.x===current.x&&direction.y===current.y)return;model.nextDirection=direction;if(statusRef.current==='ready')changeStatus('playing')}
  function movePaddle(clientX:number,rect:DOMRect){const model=modelRef.current;model.paddleX=Math.max(42,Math.min(W-42,(clientX-rect.left)/rect.width*W));model.playerX=Math.max(20,Math.min(W-20,(clientX-rect.left)/rect.width*W))}
  function keyDown(event:KeyboardEvent){const key=event.key.toLowerCase();const arrows=['arrowup','arrowdown','arrowleft','arrowright',' ','spacebar'];if(arrows.includes(key))event.preventDefault();if(game==='snake'){const map:Record<string,Point>={arrowup:{x:0,y:-1},w:{x:0,y:-1},z:{x:0,y:-1},arrowdown:{x:0,y:1},s:{x:0,y:1},arrowleft:{x:-1,y:0},a:{x:-1,y:0},q:{x:-1,y:0},arrowright:{x:1,y:0},d:{x:1,y:0}};if(map[key])setSnakeDirection(map[key]);if(key===' '&&statusRef.current==='playing')pauseGame();return}if(key==='p'){pauseGame();return}if(key===' '||key==='spacebar'){if(statusRef.current!=='playing')return;if(game==='invaders')keysRef.current.add('fire');else pauseGame();return}if(['arrowleft','a','q','arrowright','d'].includes(key))keysRef.current.add(key)}
  function keyUp(event:KeyboardEvent){const key=event.key.toLowerCase();keysRef.current.delete(key);if(key===' '||key==='spacebar')keysRef.current.delete('fire')}
  useEffect(()=>{window.addEventListener('keydown',keyDown,{passive:false});window.addEventListener('keyup',keyUp);const onBlur=()=>{if(statusRef.current==='playing')changeStatus('paused')};window.addEventListener('blur',onBlur);return()=>{window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);window.removeEventListener('blur',onBlur)}},[game]);
  useEffect(()=>{
    const canvas=canvasRef.current;const ctx=canvas?.getContext('2d');if(!canvas||!ctx)return;
    const H=height;const dpr=Math.min(window.devicePixelRatio||1,2);canvas.width=width*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
    let raf=0;let previous=performance.now();let snakeAccumulator=0;
    const loseLife=()=>{const m=modelRef.current;m.lives-=1;setLives(m.lives);if(m.lives<=0){m.won=false;changeStatus('over')}else{m.ballX=W/2;m.ballY=H-105;m.ballVX=(Math.random()>.5?1:-1)*145;m.ballVY=-220}};
    const scoreBy=(amount:number)=>recordScore(modelRef.current.score+amount);
    const update=(dt:number)=>{
      const m=modelRef.current;const seconds=dt/1000;const keys=keysRef.current;
      if(game==='snake'){
        snakeAccumulator+=dt;
        while(snakeAccumulator>=128&&statusRef.current==='playing'){
          snakeAccumulator-=128;if(m.nextDirection){m.direction=m.nextDirection;m.nextDirection=null}
          const head={x:m.snake[0].x+m.direction.x,y:m.snake[0].y+m.direction.y};
          const ate=!!m.food&&head.x===m.food.x&&head.y===m.food.y;const body=ate?m.snake:m.snake.slice(0,-1);
          if(head.x<0||head.x>=20||head.y<0||head.y>=20||body.some(part=>part.x===head.x&&part.y===head.y)){m.won=false;changeStatus('over');break}
          m.snake.unshift(head);if(ate){m.food=makeFood(m.snake);scoreBy(m.score+10);if(!m.food){m.won=true;changeStatus('over')}}else m.snake.pop();
        }
        return;
      }
      const left=keys.has('arrowleft')||keys.has('a')||keys.has('q');const right=keys.has('arrowright')||keys.has('d');
      if(game==='pong'){
        m.paddleX=Math.max(46,Math.min(W-46,m.paddleX+(right?280*seconds:0)-(left?280*seconds:0)));
        // L'ordinateur suit la balle, mais volontairement moins vite que le joueur.
        m.aiX+=Math.max(-125*seconds,Math.min(125*seconds,m.ballX-m.aiX));
        m.ballX+=m.ballVX*seconds;m.ballY+=m.ballVY*seconds;
        if(m.ballX<10||m.ballX>W-10){m.ballVX*=-1;m.ballX=Math.max(10,Math.min(W-10,m.ballX))}
        if(m.ballVY>0&&m.ballY>=H-48&&m.ballY<=H-30&&Math.abs(m.ballX-m.paddleX)<55){m.ballY=H-48;m.ballVY=-Math.abs(m.ballVY);m.ballVX+=(m.ballX-m.paddleX)*2.0}
        if(m.ballVY<0&&m.ballY<=48&&m.ballY>=30&&Math.abs(m.ballX-m.aiX)<54){m.ballY=48;m.ballVY=Math.abs(m.ballVY);m.ballVX+=(m.ballX-m.aiX)*1.4}
        // Un point est marqué dès qu'une raquette manque la balle. Premier à 5 points.
        if(m.ballY<0){m.score+=1;scoreBy(m.score);if(m.score>=5){m.won=true;changeStatus('over')}else{m.ballX=W/2;m.ballY=H/2;m.ballVX=(Math.random()>.5?1:-1)*155;m.ballVY=220}}
        else if(m.ballY>H+8){m.aiScore+=1;setAiScore(m.aiScore);if(m.aiScore>=5){m.won=false;changeStatus('over')}else{m.ballX=W/2;m.ballY=H/2;m.ballVX=(Math.random()>.5?1:-1)*155;m.ballVY=-220}}
        return;
      }
      if(game==='breakout'){
        m.paddleX=Math.max(48,Math.min(W-48,m.paddleX+(right?310*seconds:0)-(left?310*seconds:0)));
        m.ballX+=m.ballVX*seconds;m.ballY+=m.ballVY*seconds;
        if(m.ballX<8||m.ballX>W-8){m.ballVX*=-1;m.ballX=Math.max(8,Math.min(W-8,m.ballX))}
        if(m.ballY<10){m.ballY=10;m.ballVY=Math.abs(m.ballVY)}
        if(m.ballVY>0&&m.ballY>H-58&&m.ballY<H-40&&Math.abs(m.ballX-m.paddleX)<56){m.ballY=H-58;m.ballVY=-Math.abs(m.ballVY);m.ballVX+=(m.ballX-m.paddleX)*2.8}
        const brick=m.bricks.find(b=>b.alive&&m.ballX>b.x-5&&m.ballX<b.x+39&&m.ballY>b.y-5&&m.ballY<b.y+19);
        if(brick){brick.alive=false;m.ballVY*=-1;scoreBy(m.score+10);if(!m.bricks.some(b=>b.alive)){m.won=true;changeStatus('over')}}
        if(m.ballY>H+12)loseLife();
        return;
      }
      if(game==='invaders'){
        m.playerX=Math.max(20,Math.min(W-20,m.playerX+(right?260*seconds:0)-(left?260*seconds:0)));
        m.invaders.forEach(invader=>{if(invader.alive)invader.x+=m.invaderDirection*38*seconds});
        const live=m.invaders.filter(invader=>invader.alive);
        if(live.length){const min=Math.min(...live.map(v=>v.x)),max=Math.max(...live.map(v=>v.x));if(max>W-22||min<22){m.invaderDirection*=-1;live.forEach(v=>{v.y+=12;v.x=Math.max(22,Math.min(W-22,v.x))})}if(Math.max(...live.map(v=>v.y))>H-95){m.won=false;changeStatus('over')}}
        m.fireClock-=dt;if(keys.has('fire')&&m.fireClock<=0){m.bullets.push({x:m.playerX,y:H-65});m.fireClock=280}
        m.bullets=m.bullets.filter(b=>b.y>0);m.bullets.forEach(b=>b.y-=360*seconds);
        for(const bullet of m.bullets){const target=m.invaders.find(v=>v.alive&&Math.abs(v.x-bullet.x)<16&&Math.abs(v.y-bullet.y)<13);if(target){target.alive=false;bullet.y=-1000;scoreBy(m.score+10)}}
        m.enemyFireClock-=dt;if(m.enemyFireClock<=0&&live.length){const shooter=live[Math.floor(Math.random()*live.length)];m.enemyBullets.push({x:shooter.x,y:shooter.y+12});m.enemyFireClock=900+Math.random()*700}m.enemyBullets=m.enemyBullets.filter(b=>b.y<H);m.enemyBullets.forEach(b=>b.y+=230*seconds);const hit=m.enemyBullets.find(b=>Math.abs(b.x-m.playerX)<18&&b.y>H-82);if(hit){m.enemyBullets=m.enemyBullets.filter(b=>b!==hit);m.lives-=1;setLives(m.lives);if(m.lives<=0){m.won=false;changeStatus('over')}else m.playerX=W/2}if(!m.invaders.some(v=>v.alive)){m.won=true;changeStatus('over')}
      }
    };
    const draw=(time:number)=>{
      const m=modelRef.current;ctx.clearRect(0,0,width,H);
      if(game==='snake'){
        ctx.fillStyle='#aebd95';ctx.fillRect(0,0,width,H);ctx.strokeStyle='rgba(31,42,18,.10)';ctx.lineWidth=1;
        for(let i=1;i<20;i++){ctx.beginPath();ctx.moveTo(i*18,0);ctx.lineTo(i*18,H);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i*18);ctx.lineTo(width,i*18);ctx.stroke()}
        if(m.food){ctx.fillStyle='#1f2a12';ctx.beginPath();ctx.arc(m.food.x*18+9,m.food.y*18+9,6+Math.sin(time/140)*1.2,0,Math.PI*2);ctx.fill()}
        m.snake.forEach((part,index)=>roundRect(ctx,part.x*18+1,part.y*18+1,16,16,4,index===0?'#14200c':'#28351b'));
        const head=m.snake[0];ctx.fillStyle='#aebd95';ctx.fillRect(head.x*18+5,head.y*18+5,2,2);ctx.fillRect(head.x*18+11,head.y*18+5,2,2);return;
      }
      ctx.fillStyle='#10101d';ctx.fillRect(0,0,W,H);
      for(let i=0;i<34;i++){ctx.fillStyle=i%4===0?'#80fff066':'#ffffff22';ctx.fillRect((i*97)%W,(i*151)%H,2,2)}
      if(game==='pong'){
        ctx.strokeStyle='#ffffff3b';ctx.setLineDash([8,10]);ctx.beginPath();ctx.moveTo(18,H/2);ctx.lineTo(W-18,H/2);ctx.stroke();ctx.setLineDash([]);
        roundRect(ctx,m.aiX-42,30,84,11,6,'#ff5db4');roundRect(ctx,m.paddleX-42,H-41,84,11,6,'#55f2e7');
        ctx.fillStyle='#ffd84f';ctx.beginPath();ctx.arc(m.ballX,m.ballY,9,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#ffffff88';ctx.font='bold 14px monospace';ctx.textAlign='center';ctx.fillText('ORDI',W/2,20);ctx.fillStyle='#ffffffaa';ctx.font='bold 24px monospace';ctx.fillText(`${m.aiScore}  —  ${m.score}`,W/2,H/2-12);return;
      }
      if(game==='breakout'){
        const colors=['#ff65aa','#ffb54d','#ffe25b','#69e5d7','#aa88ff'];
        m.bricks.forEach((brick,index)=>{if(brick.alive)roundRect(ctx,brick.x,brick.y,37,15,4,colors[Math.floor(index/8)%colors.length])});
        roundRect(ctx,m.paddleX-42,H-45,84,12,6,'#54ede1');ctx.fillStyle='#fff0a5';ctx.beginPath();ctx.arc(m.ballX,m.ballY,8,0,Math.PI*2);ctx.fill();return;
      }
      m.invaders.forEach((invader,index)=>{if(!invader.alive)return;const color=['#73f2d3','#ffe56f','#ff6aa9','#a58bff'][Math.floor(index/7)%4];roundRect(ctx,invader.x-13,invader.y-9,26,17,5,color);ctx.fillStyle='#171426';ctx.fillRect(invader.x-7,invader.y-3,3,3);ctx.fillRect(invader.x+4,invader.y-3,3,3);ctx.fillRect(invader.x-9,invader.y+7,5,3);ctx.fillRect(invader.x+4,invader.y+7,5,3)});
      ctx.fillStyle='#5af1df';ctx.beginPath();ctx.moveTo(m.playerX,H-76);ctx.lineTo(m.playerX-17,H-52);ctx.lineTo(m.playerX+17,H-52);ctx.closePath();ctx.fill();m.bullets.forEach(b=>{ctx.fillStyle='#ffe25b';ctx.fillRect(b.x-2,b.y-8,4,14)});m.enemyBullets.forEach(b=>{ctx.fillStyle='#ff5db4';ctx.fillRect(b.x-3,b.y-7,6,12)});
    };
    const frame=(now:number)=>{const dt=Math.min(40,now-previous);previous=now;if(statusRef.current==='playing')update(dt);draw(now);raf=requestAnimationFrame(frame)};
    raf=requestAnimationFrame(frame);return()=>cancelAnimationFrame(raf);
  },[game,height,width]);
  function pointerDown(event:ReactPointerEvent<HTMLCanvasElement>){const rect=event.currentTarget.getBoundingClientRect();if(game==='snake'){swipeRef.current={x:event.clientX,y:event.clientY};return}movePaddle(event.clientX,rect);event.currentTarget.setPointerCapture(event.pointerId)}
  function pointerMove(event:ReactPointerEvent<HTMLCanvasElement>){if(game==='pong'||game==='breakout'||game==='invaders'){if(event.buttons||event.pointerType==='touch')movePaddle(event.clientX,event.currentTarget.getBoundingClientRect())}}
  function pointerUp(event:ReactPointerEvent<HTMLCanvasElement>){if(game!=='snake'||!swipeRef.current)return;const dx=event.clientX-swipeRef.current.x,dy=event.clientY-swipeRef.current.y;swipeRef.current=null;if(Math.max(Math.abs(dx),Math.abs(dy))<18)return;setSnakeDirection(Math.abs(dx)>Math.abs(dy)?{x:dx>0?1:-1,y:0}:{x:0,y:dy>0?1:-1})}
  function heldButton(key:string,pressed:boolean){if(pressed)keysRef.current.add(key);else keysRef.current.delete(key)}
  const statusText=status==='ready'?'Prêt à jouer':status==='paused'?'Pause':game==='pong'?(modelRef.current.won?'Tu as gagné la partie !':'L’ordinateur remporte la partie.') :modelRef.current.won&&game==='snake'?'Grille complète !':game==='invaders'&&modelRef.current.won?'Planète sauvée !':game==='breakout'&&modelRef.current.won?'Bravo, toutes les briques !':'Partie terminée';
  return <section className="arcade-game">
    <div className="arcade-game-head"><button className="arcade-back" onClick={onBack}>← Tous les jeux</button><div className="arcade-game-title"><span>{GAMES.find(entry=>entry.id===game)?.icon}</span><h3>{GAMES.find(entry=>entry.id===game)?.title}</h3></div><div className="arcade-scores">{game==='pong'?<><div><small>TOI</small><b>{score}</b></div><div><small>ORDI</small><b>{aiScore}</b></div></>:<><div><small>SCORE</small><b>{score}</b></div><div><small>RECORD</small><b>{best}</b></div>{(game==='breakout'||game==='invaders')&&<div><small>VIES</small><b>{lives}</b></div>}</>}</div></div>
    <div className={'arcade-play-area '+(game==='snake'?'snake':'portrait')}><canvas ref={canvasRef} aria-label={'Partie de '+game} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}/>{status!=='playing'&&<div className="arcade-overlay"><span>{status==='ready'?'🕹️':status==='paused'?'⏸️':modelRef.current.won?'🏆':'👾'}</span><h4>{statusText}</h4><p>{status==='ready'?GAMES.find(entry=>entry.id===game)?.controls:status==='paused'?'Reprends quand tu veux.':'Ton meilleur score est conservé sur cet appareil.'}</p><button className="primary" onClick={()=>status==='paused'?changeStatus('playing'):startGame()}>{status==='paused'?'Reprendre':status==='ready'?'Jouer':'Rejouer'}</button></div>}</div>
    <div className="arcade-touch-controls">
      {game==='snake'&&<div className="arcade-dpad"><button className="up" aria-label="Haut" onClick={()=>setSnakeDirection({x:0,y:-1})}>▲</button><button className="left" aria-label="Gauche" onClick={()=>setSnakeDirection({x:-1,y:0})}>◀</button><button className="right" aria-label="Droite" onClick={()=>setSnakeDirection({x:1,y:0})}>▶</button><button className="down" aria-label="Bas" onClick={()=>setSnakeDirection({x:0,y:1})}>▼</button></div>}
      {game!=='snake'&&<><button className="arcade-control" onPointerDown={e=>{e.preventDefault();heldButton('arrowleft',true);e.currentTarget.setPointerCapture(e.pointerId)}} onPointerUp={()=>heldButton('arrowleft',false)} onPointerCancel={()=>heldButton('arrowleft',false)} onLostPointerCapture={()=>heldButton('arrowleft',false)}>◀<small>Gauche</small></button><span className="arcade-touch-hint">{game==='invaders'?'Déplace et tire': 'Glisse sur le plateau'}</span><button className="arcade-control" onPointerDown={e=>{e.preventDefault();heldButton('arrowright',true);e.currentTarget.setPointerCapture(e.pointerId)}} onPointerUp={()=>heldButton('arrowright',false)} onPointerCancel={()=>heldButton('arrowright',false)} onLostPointerCapture={()=>heldButton('arrowright',false)}>▶<small>Droite</small></button>{game==='invaders'&&<button className="arcade-fire" onPointerDown={e=>{e.preventDefault();heldButton('fire',true);e.currentTarget.setPointerCapture(e.pointerId)}} onPointerUp={()=>heldButton('fire',false)} onPointerCancel={()=>heldButton('fire',false)} onLostPointerCapture={()=>heldButton('fire',false)}>FEU</button>}</>}
    </div>
    <div className="arcade-footer"><p>{game==='snake'?'Flèches · ZQSD · balayage tactile':game==='invaders'?'Espace pour tirer · P pour pause': '← / → ou déplacement tactile · P pour pause'}</p><button className="secondary" onClick={pauseGame} disabled={status==='ready'||status==='over'}>{status==='paused'?'▶ Reprendre':'Ⅱ Pause'}</button></div>
  </section>;
}

function SimonGame({onBack}:{onBack:()=>void}){
  const [sequence,setSequence]=useState<number[]>([]);const sequenceRef=useRef<number[]>([]);const progressRef=useRef(0);const lockedRef=useRef(true);const timersRef=useRef<number[]>([]);
  const [active,setActive]=useState(-1);const [isLocked,setIsLocked]=useState(true);const [status,setStatus]=useState<GameStatus>('ready');const [best,setBest]=useState(()=>loadBest('simon'));
  function clearTimers(){timersRef.current.forEach(timer=>window.clearTimeout(timer));timersRef.current=[]}
  function showSequence(values:number[]){timersRef.current=[];lockedRef.current=true;setIsLocked(true);values.forEach((value,index)=>{timersRef.current.push(window.setTimeout(()=>setActive(value),index*620));timersRef.current.push(window.setTimeout(()=>setActive(-1),index*620+330))});timersRef.current.push(window.setTimeout(()=>{lockedRef.current=false;setIsLocked(false)},values.length*620))}
  function start(){clearTimers();const first=[Math.floor(Math.random()*4)];sequenceRef.current=first;progressRef.current=0;setSequence(first);setStatus('playing');showSequence(first)}
  function choose(index:number){if(status!=='playing'||lockedRef.current)return;setActive(index);timersRef.current.push(window.setTimeout(()=>setActive(-1),180));if(sequenceRef.current[progressRef.current]!==index){lockedRef.current=true;setIsLocked(true);setStatus('over');const record=sequenceRef.current.length-1;if(record>loadBest('simon')){saveBest('simon',record);setBest(record)}return}progressRef.current+=1;if(progressRef.current===sequenceRef.current.length){lockedRef.current=true;setIsLocked(true);const next=[...sequenceRef.current,Math.floor(Math.random()*4)];timersRef.current.push(window.setTimeout(()=>{sequenceRef.current=next;progressRef.current=0;setSequence(next);showSequence(next)},750))}}
  useEffect(()=>()=>clearTimers(),[]);
  return <section className="arcade-game simon-game"><div className="arcade-game-head"><button className="arcade-back" onClick={onBack}>← Tous les jeux</button><div className="arcade-game-title"><span>🟢</span><h3>Simon</h3></div><div className="arcade-scores"><div><small>TOUR</small><b>{status==='ready'?0:Math.max(0,sequence.length)}</b></div><div><small>RECORD</small><b>{best}</b></div></div></div><p className="simon-instruction">{status==='ready'?'Mémorise la séquence et répète-la.':status==='over'?'Oups ! Essaie encore.':isLocked?'Observe bien…':'À toi de jouer !'}</p><div className="simon-board">{['#ff5c9e','#ffd84d','#4ce0ca','#8d70ff'].map((color,index)=><button key={color} aria-label={'Couleur '+(index+1)} className={active===index?'lit':''} style={{'--pad-color':color} as CSSProperties} onClick={()=>choose(index)} disabled={status!=='playing'||isLocked}/>)}</div><div className="simon-actions"><button className="primary" onClick={start}>{status==='ready'?'Commencer':status==='over'?'Rejouer':'Recommencer'}</button></div></section>;
}

export default function Arcade(){
  const [selected,setSelected]=useState<GameId|null>(null);
  return <section className="arcade-page"><div className="arcade-intro"><div><span className="eyebrow">ARCADE RÉTRO · MINI-JEUX</span><h3>La pause récré de la Geekothèque</h3><p>Un joystick, quelques pixels et un petit retour en enfance.</p></div><span className="arcade-cabinet">🕹️</span></div>{selected?(selected==='simon'?<SimonGame onBack={()=>setSelected(null)}/>:<CanvasGame key={selected} game={selected} onBack={()=>setSelected(null)}/>):<><div className="arcade-game-grid">{GAMES.map(game=><button key={game.id} className="arcade-game-card" onClick={()=>setSelected(game.id)}><span className="arcade-game-icon">{game.icon}</span><b>{game.title}</b><small>{game.description}</small><span className="arcade-card-link">Jouer →</span></button>)}</div><p className="arcade-local-note">Les records sont gardés sur cet appareil et ne sont pas envoyés sur ton compte.</p></>}</section>;
}
