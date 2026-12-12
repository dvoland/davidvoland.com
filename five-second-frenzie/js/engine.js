/* Five Second FrenziE - web port engine (WinForms-style mini runtime) */
(function(){
"use strict";
var PT = 96/72;
var FAMILY = {
  "Microsoft Sans Serif": "'Microsoft Sans Serif', Tahoma, Arial, Helvetica, sans-serif",
  "Segoe Print": "'Segoe Print', 'Comic Sans MS', 'Chalkboard SE', 'Marker Felt', cursive",
  "Comic Sans MS": "'Comic Sans MS', 'Chalkboard SE', cursive"
};
var CURSOR = {Hand:"pointer", No:"not-allowed", Cross:"crosshair", PanEast:"e-resize", WaitCursor:"wait", Default:"default"};
var DEFAULT_FONT = {family:"Microsoft Sans Serif", size:8.25};
var COARSE = (window.matchMedia && matchMedia("(pointer: coarse)").matches) || /[?&]touch=1/.test(location.search);

/* ---------------- global game state (Variables.vb) ---------------- */
var G = window.G = {};
function resetGame(){
  G.lives = 10; G.playerName = "Anonymous";
  G.clearHS = true; G.updateHS = true;
  G.cur = []; G.curInc = []; G.scoreStr = [];
  for (var i=1;i<=20;i++){ G.cur[i]=0; G.curInc[i]=false; G.scoreStr[i]= i + (i<10?"            ":"          ") + "N/A"; }
  G.levelsRemaining = 20; G.decTotalScore = 0;
}
resetGame(); G.resetGame = resetGame; G.levelSelectVisible = false;
G.curStr = function(n){ return G.curInc[n] ? (G.cur[n]/10).toFixed(1) : "0"; };

/* ---------------- high scores (localStorage replaces FiveeSecondFrenzieTopScores.txt) ---------------- */
var HS_KEY = "fiveSecondFrenzie.topScores";
var HS_DEFAULT = "David  67.8  Rob  102.1  Andrew  287.6  Kabba  603.9  Piron  806.5";
G.HS_DEFAULT = HS_DEFAULT;
G.readScoresText = function(){ try { return localStorage.getItem(HS_KEY) || HS_DEFAULT; } catch(e){ return G._memHS || HS_DEFAULT; } };
G.writeScoresText = function(t){ try { localStorage.setItem(HS_KEY, t); } catch(e){ G._memHS = t; } };
/* same tokenizer as GetOldHighScores(): split after every 2 consecutive spaces */
G.parseScores = function(text){
  var items=[], line="", sc=0;
  for (var i=0;i<text.length;i++){ var ch=text[i]; line+=ch; if (ch===" "){ if (sc===1){ items.push(line); line=""; } sc++; } else sc=0; }
  items.push(line);
  var out=[]; for (var k=0;k<5;k++) out.push({name:(items[k*2]||"").replace(/\s+$/,""), score:parseFloat(items[k*2+1])||0, scoreText:(items[k*2+1]||"0").trim()});
  return out;
};
G.scoresToText = function(list){ return list.map(function(s){ return s.name + "  " + s.scoreText; }).join("  "); };

/* ---------------- DOM shell ---------------- */
var app, stageWrap, win, titleText, client, keybar, modalLayer, ctxMenu, rcToggle;
var current = null;      // main form instance
var dialogStack = [];    // modal dialog forms (ShowDialog)
var modalCount = 0;
function el(tag, cls, parent){ var e=document.createElement(tag); if (cls) e.className=cls; if (parent) parent.appendChild(e); return e; }

function buildShell(){
  app = document.getElementById("app");
  stageWrap = el("div","stage-wrap",app);
  modalLayer = el("div","modal-layer",document.body);
  ctxMenu = el("div","ctx-menu",document.body); ctxMenu.style.display="none";
  keybar = el("div","keybar",app);
  var tools = el("div","tools",app);
  var t1 = el("button","tool-btn",tools); t1.textContent = "On-screen controls"; t1.onclick=function(){ COARSE=!COARSE; refreshKeybar(); };
  rcToggle = el("button","tool-btn rc-toggle",tools); rcToggle.textContent = "Right-click mode: off";
  rcToggle.onclick=function(){ G.rcArmed=!G.rcArmed; rcToggle.textContent="Right-click mode: "+(G.rcArmed?"ON (next tap)":"off"); rcToggle.classList.toggle("on",G.rcArmed); };
  window.addEventListener("resize", fit);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("pointerdown", function(e){ if (ctxMenu.style.display!=="none" && !ctxMenu.contains(e.target)) hideCtx(); }, true);
}

/* ---------------- color/font helpers ---------------- */
function cssFont(f){ f=f||DEFAULT_FONT; return (f.italic?"italic ":"")+(f.bold?"bold ":"")+(f.size*PT).toFixed(2)+"px "+(FAMILY[f.family]||("'"+f.family+"', sans-serif")); }
function bgLayout(layout, w, h){
  switch(layout){
    case "Stretch": return {size:"100% 100%", repeat:"no-repeat", pos:"0 0"};
    case "None": return {size:"auto", repeat:"no-repeat", pos:"0 0"};
    case "Center": return {size:"auto", repeat:"no-repeat", pos:"center"};
    case "Zoom": return {size:"contain", repeat:"no-repeat", pos:"center"};
    default: return {size:"auto", repeat:"repeat", pos:"0 0"}; // Tile (WinForms default)
  }
}
function asset(f){ return "assets/"+f; }

/* ---------------- Control ---------------- */
function Ctl(form, name, def){
  this.form=form; this.name=name; this.type=def.type; this.def=def;
  this.parentName = def.parent || "";
  this._x=def.x||0; this._y=def.y||0; this._w=def.w||0; this._h=def.h||0;
  this._visible = def.visible!==false; this._enabled = def.enabled!==false;
  this._text = def.text!=null ? def.text : "";
  this._fore = def.foreColor || null; this._back = def.backColor || null;
  this._image = def.image || null; this._bgImage = def.backgroundImage || null;
  this._align = def.textAlign || (this.type==="Button"?"MiddleCenter":"TopLeft");
  this._cursor = def.cursor || null; this._value = def.value!=null?def.value:0;
  this.children=[];
}
var P = Ctl.prototype;
function prop(name, field){ Object.defineProperty(P, name, {get:function(){return this[field];}, set:function(v){ this[field]=v; this.render(); }}); }
prop("x","_x"); prop("y","_y"); prop("width","_w"); prop("height","_h"); prop("visible","_visible"); prop("enabled","_enabled");
prop("text","_text"); prop("foreColor","_fore"); prop("backColor","_back"); prop("image","_image"); prop("textAlign","_align"); prop("cursor","_cursor"); prop("value","_value");
P.loc = function(x,y){ this._x=x; this._y=y; this.render(); };
P.absX = function(){ var p=this.parentName?this.form.c[this.parentName]:null; return this._x + (p?p.absX():0); };
P.absY = function(){ var p=this.parentName?this.form.c[this.parentName]:null; return this._y + (p?p.absY():0); };
P.isShown = function(){ if (!this._visible) return false; var p=this.parentName?this.form.c[this.parentName]:null; return p?p.isShown():true; };
P.create = function(container){
  var d=this.def, t=this.type, e;
  if (t==="TextBox"){ e = el(d.multiline?"textarea":"input","ctl textbox",container); if (!d.multiline) e.type="text"; if (d.maxLength) e.maxLength=d.maxLength; e.value=this._text; e.spellcheck=false; e.autocomplete="off";
    var self=this; e.addEventListener("input",function(){ self._text=e.value; }); }
  else if (t==="NumericUpDown"){ e = el("input","ctl numeric",container); e.type="number"; e.min=d.minimum||0; e.max=d.maximum||100; e.value=this._value; var s2=this; e.addEventListener("input",function(){ var v=parseInt(e.value,10); if(!isNaN(v)) s2._value=Math.max(d.minimum||0,Math.min(d.maximum||100,v)); }); e.addEventListener("change",function(){ e.value=s2._value; }); }
  else e = el("div","ctl t-"+t,container);
  if (t==="Label"||t==="Button"){ this.textEl = el("span","txt",e); }
  if (t==="ProgressBar"){ this.fill = el("div","pfill",e); }
  if (t==="ListBox"){ this.items=[]; }
  if (t==="GroupBox"){ this.legend = el("span","legend",e); this.inner = el("div","gb-inner",e); }
  e.dataset.name=this.name; this.e=e; this.render();
  return e;
};
P.render = function(){
  var e=this.e; if (!e) return; var d=this.def, t=this.type, s=e.style, F=this.form;
  s.left=this._x+"px"; s.top=this._y+"px";
  var auto = d.autoSize && t==="Label";
  if (auto){ s.width="auto"; s.height="auto"; s.whiteSpace="pre"; } else { s.width=this._w+"px"; s.height=this._h+"px"; }
  s.display = this._visible ? "" : "none";
  s.font = cssFont(d.font);
  if (d.font && d.font.underline) s.textDecoration="underline";
  s.color = this._fore || (t==="TextBox"||t==="ListBox"||t==="NumericUpDown" ? "#000" : (this._enabled? "#000":"#6d6d6d"));
  if (!this._enabled && (t==="Button")) s.color="#8d8d8d";
  // background
  var back=this._back;
  if (back==="transparent"){
    // WinForms transparent label: shows the parent form's background (not sibling controls)
    s.backgroundColor="var(--formbg)";
    if (F.bgImage){ var L=bgLayout(F.bgLayout); s.backgroundImage="url('"+asset(F.bgImage)+"')"; s.backgroundRepeat=L.repeat;
      s.backgroundSize = L.size==="100% 100%" ? (F.w+"px "+F.h+"px") : L.size; s.backgroundPosition=(-this.absX())+"px "+(-this.absY())+"px"; }
    else s.backgroundImage="none";
  } else {
    if (back) s.backgroundColor=back;
    else if (t==="TextBox"||t==="ListBox"||t==="NumericUpDown") s.backgroundColor="#fff";
    else if (t==="Button") s.backgroundColor="#E1E1E1";
    else if (t==="PictureBox") s.backgroundColor="transparent";
    else s.backgroundColor="var(--formbg)"; // ambient BackColor
    var img = t==="PictureBox" ? this._image : this._bgImage;
    if (img){
      s.backgroundImage="url('"+asset(img)+"')";
      if (t==="PictureBox"){ var m=d.sizeMode; s.backgroundRepeat="no-repeat";
        if (m==="StretchImage"){ s.backgroundSize="100% 100%"; s.backgroundPosition="0 0"; }
        else if (m==="CenterImage"){ s.backgroundSize="auto"; s.backgroundPosition="center"; }
        else if (m==="Zoom"){ s.backgroundSize="contain"; s.backgroundPosition="center"; }
        else { s.backgroundSize="auto"; s.backgroundPosition="0 0"; } }
      else { var L2=bgLayout(d.backgroundImageLayout); s.backgroundSize=L2.size; s.backgroundRepeat=L2.repeat; s.backgroundPosition=L2.pos; }
    } else s.backgroundImage="none";
  }
  var cur = this._cursor || (t==="TextBox"?"Default":null);
  s.cursor = cur ? (CURSOR[cur]||"default") : "";
  if (d.borderStyle==="Fixed3D") s.border="2px inset #ddd"; else if (d.borderStyle==="FixedSingle") s.border="1px solid #000";
  if (this.textEl){
    this.textEl.textContent = this._text;
    var a=this._align, v=/^Top/.test(a)?"flex-start":/^Bottom/.test(a)?"flex-end":"center", h=/Left$/.test(a)?"flex-start":/Right$/.test(a)?"flex-end":"center";
    s.alignItems=v; s.justifyContent=h; this.textEl.style.textAlign = h==="center"?"center":h==="flex-end"?"right":"left";
  }
  if (t==="ProgressBar") this.fill.style.width=Math.max(0,Math.min(100,this._value))+"%";
  if (t==="GroupBox") this.legend.textContent=this._text;
  if (t==="NumericUpDown" && document.activeElement!==e) e.value=this._value;
  if (t==="TextBox" && e.value!==this._text) e.value=this._text;
  if (t==="TextBox"){ e.style.textAlign = d.textAlign==="Center"?"center":"left"; }
  if (t==="ListBox"){ e.innerHTML=""; var lh=(d.itemHeight||13); for (var i=0;i<this.items.length;i++){ var r=el("div","li",e); r.textContent=this.items[i]; r.style.height=lh+"px"; r.style.lineHeight=lh+"px"; } }
};
P.setItems = function(arr){ this.items=arr.slice(); this.render(); };
P.contains = function(px,py){ var x=this.absX(), y=this.absY(), w=this._w, h=this._h; if (this.def.autoSize && this.e){ w=this.e.offsetWidth; h=this.e.offsetHeight; } return px>=x && py>=y && px<x+w && py<y+h; };
P.focus = function(){ var e=this.e; if (e && e.focus) setTimeout(function(){ try{ e.focus(); }catch(_){} },0); };

/* ---------------- Timer ---------------- */
function Timer(form, name, def){ this.form=form; this.name=name; this._interval=def.interval||100; this._enabled=false; this.id=null; if (def.enabled) this.enabled=true; }
Object.defineProperty(Timer.prototype,"enabled",{get:function(){return this._enabled;}, set:function(v){ v=!!v; if (v===this._enabled) return; this._enabled=v; this._restart(); }});
Object.defineProperty(Timer.prototype,"interval",{get:function(){return this._interval;}, set:function(v){ this._interval=v; if (this._enabled) this._restart(); }});
Timer.prototype._restart=function(){ var self=this; if (this.id) clearInterval(this.id); this.id=null;
  if (this._enabled && !this.form.closed) this.id=setInterval(function(){ self._tick(); }, this._interval); };
Timer.prototype._tick=function(){ var F=this.form; if (F.closed){ clearInterval(this.id); return; } if (modalCount>0 || F.busy) return; if (dialogStack.length && F!==dialogStack[dialogStack.length-1]) return;
  var h=F.L.tick && F.L.tick[this.name]; if (h){ try { h.call(F); } catch(err){ console.error(err); } } };
Timer.prototype.stop=function(){ if (this.id) clearInterval(this.id); this.id=null; };

/* ---------------- Form ---------------- */
function Form(name, opts){
  var def = window.FORMS[name]; if (!def) throw new Error("No form "+name);
  this.name=name; this.def=def; this.dialog=!!(opts&&opts.dialog);
  var p=def.props; this.w=p.w; this.h=p.h; this._text=p.text||"";
  this._back = p.backColor || "#F0F0F0"; this.bgImage=p.backgroundImage||null; this.bgLayout=p.backgroundImageLayout||"Tile";
  this.sizable = !p.formBorderStyle; this.keyPreview=!!p.keyPreview;
  this.c={}; this.t={}; this.vars={};
  this.L = (window.LOGIC[name]||function(){return {};})(this) || {};
}
var FP = Form.prototype;
Object.defineProperty(FP,"text",{get:function(){return this._text;},set:function(v){ this._text=v; if (this.titleEl) this.titleEl.textContent=v; }});
Object.defineProperty(FP,"backColor",{get:function(){return this._back;},set:function(v){ this._back=v; this.applyBg(); }});
Object.defineProperty(FP,"backgroundImage",{get:function(){return this.bgImage;},set:function(v){ this.bgImage=v; this.applyBg(); }});
FP.applyBg = function(){ if (!this.clientEl) return; var s=this.clientEl.style; s.setProperty("--formbg", this._back); s.backgroundColor=this._back;
  if (this.bgImage){ var L=bgLayout(this.bgLayout); s.backgroundImage="url('"+asset(this.bgImage)+"')"; s.backgroundSize=L.size; s.backgroundRepeat=L.repeat; s.backgroundPosition=L.pos; } else s.backgroundImage="none";
  for (var k in this.c) if (this.c[k]._back==="transparent") this.c[k].render(); };
FP.red = function(){ this.backgroundImage=null; this.backColor="#FF0000"; };
FP.mount = function(){
  var self=this, def=this.def;
  var w = this.win = el("div","win"+(this.dialog?" dialog":"")+(this.sizable?" sizable":""));
  var tb = el("div","titlebar",w); var ic=el("img","ticon",tb); ic.src="assets/icon.ico"; ic.alt="";
  this.titleEl = el("span","ttext",tb); this.titleEl.textContent=this._text;
  var xb = el("button","tclose",tb); xb.textContent="\u2715"; xb.title="Close"; xb.addEventListener("click",function(e){ e.stopPropagation(); self.userClose(); });
  var cl = this.clientEl = el("div","client",w); cl.style.width=this.w+"px"; cl.style.height=this.h+"px";
  this.applyBg();
  // controls & timers
  var ctlNames=[]; for (var n in def.controls){ var cd=def.controls[n]; if (cd.type==="Timer"){ this.t[n]=null; continue; } ctlNames.push(n); }
  for (var i=0;i<ctlNames.length;i++){ var nm=ctlNames[i]; this.c[nm]=new Ctl(this,nm,def.controls[nm]); }
  // z-order: first added = top-most within same parent
  var order=def.order.slice(); this.top=[];
  for (var j=0;j<order.length;j++){ var c=this.c[order[j]]; if (!c) continue; if (c.parentName) this.c[c.parentName].children.push(c); else this.top.push(c); }
  function createList(list, container){ for (var k=list.length-1;k>=0;k--){ var ce=list[k].create(container); ce.style.zIndex=String(list.length-k); if (list[k].children.length) createList(list[k].children, list[k].inner||ce); } }
  createList(this.top, cl);
  if (this.sizable){ ["r","b","rb"].forEach(function(dir){ var h=el("div","grip grip-"+dir,w); h.addEventListener("pointerdown",function(e){ self.startResize(e,dir); }); }); }
  bindPointer(this);
  return w;
};
FP.startTimers = function(){ for (var n in this.t){ this.t[n]=new Timer(this,n,this.def.controls[n]); } };
FP.close = function(){ this.closed=true; for (var n in this.t) if (this.t[n]) this.t[n].stop(); if (this.win && this.win.parentNode) this.win.parentNode.removeChild(this.win); };
FP.userClose = async function(){
  if (this.dialog){ closeDialog(this); return; }
  if (this.L.onUserClose){ return this.L.onUserClose.call(this); }
  if (this.name==="frmTitlePage"||this.name==="frmInstructions"||this.name==="frmFinalScore"){ exitApp(); return; }
  if (this.t.TimerScore) this.t.TimerScore.enabled=false;
  var r = await msgbox("Quit entire game and lose all Progress?\r\n \r\nClick 'Yes' to quit entire game.\r\nClick 'no' to restart this level only.","Quit?","YesNo","question");
  if (r==="Yes") exitApp(); else go(this.name);
};
FP.resize = function(w,h){ this.w=Math.max(120,Math.round(w)); this.h=Math.max(60,Math.round(h)); this.clientEl.style.width=this.w+"px"; this.clientEl.style.height=this.h+"px"; fit(); };
FP.startResize = function(e, dir){
  e.preventDefault(); e.stopPropagation(); var self=this, sc=G.scale||1, sx=e.clientX, sy=e.clientY, w0=this.w, h0=this.h, began=false;
  var grip=e.target; try{ grip.setPointerCapture(e.pointerId); }catch(_){}
  function mv(ev){ var dx=(ev.clientX-sx)/sc, dy=(ev.clientY-sy)/sc; if (!began && Math.abs(dx)+Math.abs(dy)<2) return;
    if (!began){ began=true; if (self.L.on && self.L.on["form.resizebegin"]){ self.L.on["form.resizebegin"].call(self); w0=self.w; h0=self.h; sx=ev.clientX; sy=ev.clientY; dx=0; dy=0; } }
    self.resize(dir.indexOf("r")>=0?w0+dx:self.w, dir.indexOf("b")>=0?h0+dy:self.h); }
  function up(){ grip.removeEventListener("pointermove",mv); grip.removeEventListener("pointerup",up); grip.removeEventListener("pointercancel",up); }
  grip.addEventListener("pointermove",mv); grip.addEventListener("pointerup",up); grip.addEventListener("pointercancel",up);
};
/* hit test in client coords (top-most visible control) */
FP.hit = function(px,py){
  function walk(list){ for (var i=0;i<list.length;i++){ var c=list[i]; if (!c._visible) continue; if (c.contains(px,py)){ if (c.children.length){ var r=walk(c.children); if (r) return r; } return c; } } return null; }
  return walk(this.top);
};
FP.fire = function(key){ var h=this.L.on && this.L.on[key]; if (h){ var a=Array.prototype.slice.call(arguments,1); try { return h.apply(this,a); } catch(err){ console.error(err); } } };
/* common helpers used by level logic */
FP.store = function(n){ G.scoreStr[n] = n + (n<10?"            ":"          ") + G.curStr(n) + " seconds"; G.levelsRemaining -= 1; };
FP.addScore = function(n, tenths){ G.cur[n]+=tenths; G.curInc[n]=true; };
FP.strike = async function(){ var r = await msgbox("That's a strike.","Try again!","OK","warning"); if (this.closed) return; G.lives -= 1; go(this.name); };
FP.next = function(name){ go(name); };
FP.gameOver = async function(n, labelName, extra, storeAfter){ // standard TimerGameOver body
  for (var k in this.t) if (k!=="TimerShowRank" && this.t[k] && /GameOver|Score/.test(k)) this.t[k].enabled=false;
  if (!storeAfter){ this.store(n); G.levelsRemaining += 1; }
  this.red(); if (extra) extra.call(this); if (labelName && this.c[labelName] && !this.vars.keepGameOverText) this.c[labelName].text=":(";
  await msgbox("Game Over","U DONE!","OK","warning");
  if (storeAfter){ this.store(n); G.levelsRemaining += 1; }
  go("frmFinished");
};
FP.livesLabel = function(){ if (this.c.lblLives) this.c.lblLives.text = "Lives Remaining: " + G.lives; };
FP.hide = function(names){ var self=this; names.forEach(function(n){ if (self.c[n]) self.c[n].visible=false; }); };
FP.show = function(names){ var self=this; names.forEach(function(n){ if (self.c[n]) self.c[n].visible=true; }); };
FP.setEnabled = function(names, v){ var self=this; names.forEach(function(n){ if (self.c[n]) self.c[n].enabled=v; }); };

/* ---------------- pointer: hover (MouseEnter), click, double-click, context menu ---------------- */
function toClient(F, e){ var r=F.clientEl.getBoundingClientRect(), sc=r.width/F.w; return {x:(e.clientX-r.left)/sc, y:(e.clientY-r.top)/sc}; }
function bindPointer(F){
  var cl=F.clientEl; F.hover=undefined; F.lastPt=null;
  function setHover(target){ // target: Ctl, "form", or null (outside)
    if (target===F.hover) return; F.hover=target;
    if (target==="form") F.fire("form.mouseenter"); else if (target && target._enabled) F.fire(target.name+".mouseenter");
  }
  function sweep(pt, interpolate){
    if (interpolate && F.lastPt){ var dx=pt.x-F.lastPt.x, dy=pt.y-F.lastPt.y, dist=Math.sqrt(dx*dx+dy*dy), steps=Math.floor(dist/4);
      for (var i=1;i<steps;i++){ var q={x:F.lastPt.x+dx*i/steps, y:F.lastPt.y+dy*i/steps}; var h=F.hit(q.x,q.y); setHover(h||"form"); } }
    var h2=F.hit(pt.x,pt.y); setHover(h2||"form"); F.lastPt=pt;
  }
  F.sweep=sweep;
  cl.addEventListener("pointermove",function(e){ if (modalCount) return; var pt=toClient(F,e); sweep(pt, e.pointerType!=="mouse");
    if (F.lp && (Math.abs(pt.x-F.lp.x)>10||Math.abs(pt.y-F.lp.y)>10)){ clearTimeout(F.lp.id); F.lp=null; } });
  cl.addEventListener("pointerleave",function(e){ if (e.pointerType==="mouse"){ F.hover=null; F.lastPt=null; } });
  cl.addEventListener("pointerdown",function(e){
    if (modalCount) return; var tag=e.target.tagName; var pt=toClient(F,e);
    sweep(pt, e.pointerType!=="mouse");
    var target=F.hit(pt.x,pt.y);
    if (e.button===2 || G.rcArmed){ if (G.rcArmed){ G.rcArmed=false; rcToggle.textContent="Right-click mode: off"; rcToggle.classList.remove("on"); e.preventDefault(); openContext(F,target,e.clientX,e.clientY); F.down=null; } return; }
    if (tag!=="INPUT" && tag!=="TEXTAREA"){ e.preventDefault(); if (document.activeElement && document.activeElement.blur && document.activeElement!==document.body) document.activeElement.blur(); }
    F.down={target:target||"form", suppress:false};
    if (e.pointerType!=="mouse" && target && target.def.contextMenu){
      F.lp={x:pt.x,y:pt.y,id:setTimeout(function(){ F.down&&(F.down.suppress=true); openContext(F,target,e.clientX,e.clientY); F.lp=null; },550)}; }
  });
  cl.addEventListener("pointerup",function(e){
    if (F.lp){ clearTimeout(F.lp.id); F.lp=null; }
    if (modalCount||!F.down||e.button===2) return; var d=F.down; F.down=null; if (d.suppress) return;
    var pt=toClient(F,e); var t=F.hit(pt.x,pt.y)||"form";
    if (t!==d.target) return; // WinForms Click = down+up on same control
    if (t==="form"){ F.fire("form.click"); return; }
    if (!t._enabled) return;
    var now=Date.now();
    if (F.lastClick && F.lastClick.t===t && now-F.lastClick.time<500){ F.lastClick=null; if (F.L.on && F.L.on[t.name+".dblclick"]){ F.fire(t.name+".dblclick"); return; } }
    else F.lastClick={t:t,time:now};
    F.fire(t.name+".click");
  });
  cl.addEventListener("contextmenu",function(e){ e.preventDefault(); if (modalCount) return; if (F.lp) return; var pt=toClient(F,e); openContext(F,F.hit(pt.x,pt.y),e.clientX,e.clientY); });
}
function openContext(F, target, cx, cy){
  if (!target || !target.def.contextMenu) return; var strip=F.def.controls[target.def.contextMenu]; if (!strip||!strip.items) return;
  ctxMenu.innerHTML=""; strip.items.forEach(function(itemName){ var it=F.def.controls[itemName]||{}; var b=el("div","ctx-item",ctxMenu); b.textContent=it.text||itemName;
    b.addEventListener("click",function(ev){ ev.stopPropagation(); hideCtx(); F.fire(itemName+".click"); }); });
  ctxMenu.style.display="block"; var mw=ctxMenu.offsetWidth, mh=ctxMenu.offsetHeight;
  ctxMenu.style.left=Math.max(4,Math.min(cx, innerWidth-mw-4))+"px"; ctxMenu.style.top=Math.max(4,Math.min(cy, innerHeight-mh-4))+"px";
}
function hideCtx(){ ctxMenu.style.display="none"; }

/* ---------------- keyboard ---------------- */
var KEYMAP={" ":"Space","Spacebar":"Space","ArrowRight":"Right","ArrowLeft":"Left","ArrowUp":"Up","ArrowDown":"Down","Right":"Right","Left":"Left","Up":"Up","Down":"Down",".":"OemPeriod",">":"OemPeriod","Shift":"Shift","Enter":"Enter","Escape":"Escape"};
function keyName(k){ if (KEYMAP[k]) return KEYMAP[k]; if (k.length===1) return k.toUpperCase(); return k; }
function onKeyDown(e){
  if (modalCount){ var m=modalLayer.lastChild; if (m && m._onkey && (e.key==="Enter"||e.key==="Escape"||e.key===" ")){ e.preventDefault(); m._onkey(e.key); } return; }
  var F = dialogStack.length ? dialogStack[dialogStack.length-1] : current; if (!F) return;
  var ae=document.activeElement, inField = ae && (ae.tagName==="INPUT"||ae.tagName==="TEXTAREA");
  if (inField && !F.keyPreview) return;
  var k=keyName(e.key); if (/^(Space|Right|Left|Up|Down)$/.test(k)) e.preventDefault();
  if (F.L.on && F.L.on["form.keydown"]) F.fire("form.keydown", k);
}
G.pressKey = function(k){ var F=dialogStack.length?dialogStack[dialogStack.length-1]:current; if (!F||modalCount) return; F.fire("form.keydown", k); };

/* on-screen key bar (mobile) */
function refreshKeybar(){
  keybar.innerHTML=""; var F=current; if (!F) return; var keys=F.L.keys;
  rcToggle.style.display = (F.L.rightClick && COARSE) ? "" : "none";
  if (!keys || !COARSE){ keybar.style.display="none"; fit(); return; }
  keybar.style.display="";
  function addKey(label, k, repeat, cls){
    var b=el("button","okey"+(cls?" "+cls:""),keybar); b.textContent=label; var rep=null, del=null;
    function stop(){ clearTimeout(del); clearInterval(rep); del=rep=null; b.classList.remove("down"); }
    b.addEventListener("pointerdown",function(e){ e.preventDefault(); b.classList.add("down"); G.pressKey(k); if (repeat){ del=setTimeout(function(){ rep=setInterval(function(){ G.pressKey(k); },33); },250); } });
    b.addEventListener("pointerup",stop); b.addEventListener("pointerleave",stop); b.addEventListener("pointercancel",stop);
    b.addEventListener("contextmenu",function(e){ e.preventDefault(); });
  }
  if (keys==="letters"){
    ["QWERTYUIOP","ASDFGHJKL","ZXCVBNM."].forEach(function(row){ var r=el("div","krow",keybar); var saved=keybar; keybar=r; row.split("").forEach(function(ch){ addKey(ch, ch==="."?"OemPeriod":ch, false); }); keybar=saved; });
    var r2=el("div","krow",keybar); var sv=keybar; keybar=r2; addKey("space","Space",false,"wide"); keybar=sv;
  } else if (keys==="arrows"){
    var pad=el("div","dpad",keybar); var sv2=keybar; keybar=pad;
    addKey("\u25B2","Up",true,"k-up"); addKey("\u25C0","Left",true,"k-left"); addKey("\u25B6","Right",true,"k-right"); addKey("\u25BC","Down",true,"k-down"); keybar=sv2;
  } else if (keys==="space"){ addKey("SPACE BAR","Space",false,"wide big"); }
  fit();
}

/* ---------------- modal MessageBox ---------------- */
function msgbox(text, title, buttons, icon){
  return new Promise(function(resolve){
    modalCount++; var ov=el("div","mb-overlay",modalLayer); var box=el("div","mb win dialog",ov);
    var tb=el("div","titlebar",box); el("span","ttext",tb).textContent=title||"";
    var body=el("div","mb-body",box); var ic=el("div","mb-icon mb-"+(icon||"info"),body); ic.textContent = icon==="question"?"?":icon==="warning"?"!":"i";
    el("div","mb-text",body).textContent=text;
    var bt=el("div","mb-buttons",box);
    function done(v){ modalCount--; ov.parentNode && ov.parentNode.removeChild(ov); resolve(v); }
    var list = buttons==="YesNo" ? ["Yes","No"] : ["OK"];
    list.forEach(function(b){ var x=el("button","mb-btn",bt); x.textContent=b; x.addEventListener("click",function(){ done(b); }); });
    ov._onkey=function(k){ if (k==="Escape") done(buttons==="YesNo"?"No":"OK"); else done(buttons==="YesNo"?"No":"OK"); };
    var btns=bt.querySelectorAll("button"); setTimeout(function(){ btns[btns.length-1].focus(); },0);
  });
}
G.msgbox = msgbox;

/* ---------------- navigation ---------------- */
function go(name){
  hideCtx(); G.rcArmed=false; if (rcToggle){ rcToggle.textContent="Right-click mode: off"; rcToggle.classList.remove("on"); }
  while (dialogStack.length) closeDialog(dialogStack[dialogStack.length-1]);
  if (current) current.close();
  var F = new Form(name); current=F; window.currentForm=F;
  stageWrap.innerHTML=""; stageWrap.appendChild(F.mount());
  document.title = "Five Second FrenziE";
  F.startTimers();
  F.fire("form.load");
  refreshKeybar(); fit();
  return F;
}
function showDialog(name){
  var F=new Form(name,{dialog:true}); dialogStack.push(F); modalCount; var ov=el("div","dlg-overlay",modalLayer); F.overlay=ov; ov.appendChild(F.mount()); F.startTimers(); F.fire("form.load"); fitDialog(F); return F;
}
function closeDialog(F){ var i=dialogStack.indexOf(F); if (i>=0) dialogStack.splice(i,1); F.close(); if (F.overlay && F.overlay.parentNode) F.overlay.parentNode.removeChild(F.overlay); }
function fitDialog(F){ var fw=F.w+8, fh=F.h+34; var sc=Math.min(1.6,(innerWidth-16)/fw,(innerHeight-16)/fh); F.win.style.transform="scale("+sc+")"; F.win.style.transformOrigin="center center"; }
function exitApp(){
  if (current) current.close(); current=null; stageWrap.innerHTML=""; keybar.innerHTML=""; keybar.style.display="none";
  var d=el("div","closed",stageWrap); el("div","closed-title",d).textContent="Five Second FrenziE has closed.";
  el("div","closed-sub",d).textContent="(The original program exits here. Your top scores are saved in this browser.)";
  var b=el("button","mb-btn",d); b.textContent="Start the game again"; b.onclick=function(){ G.resetGame(); G.levelSelectVisible=false; go("frmTitlePage"); };
  G.scale=1; stageWrap.style.transform=""; stageWrap.style.width=""; stageWrap.style.height="";
}
G.go=go; G.showDialog=showDialog; G.closeDialog=closeDialog; G.exitApp=exitApp;

/* ---------------- responsive scaling ---------------- */
function fit(){
  var F=current; if (!F||!F.win) return;
  var fw=F.w+8, fh=F.h+34; // frame + title bar
  var kb = keybar.style.display==="none" ? 0 : keybar.offsetHeight+8;
  var availW = innerWidth-12, availH = innerHeight-kb-46;
  var sc=Math.min(availW/fw, availH/fh); sc=Math.min(sc, 2.2); sc=Math.max(sc,0.3);
  if (F.sizable) sc=Math.min(sc, availW/(Math.max(fw,620)));
  G.scale=sc; stageWrap.style.width=(fw*sc)+"px"; stageWrap.style.height=(fh*sc)+"px";
  F.win.style.transform="scale("+sc+")"; F.win.style.transformOrigin="0 0";
  dialogStack.forEach(fitDialog);
}

window.addEventListener("DOMContentLoaded", function(){ buildShell(); go("frmTitlePage"); });
})();
