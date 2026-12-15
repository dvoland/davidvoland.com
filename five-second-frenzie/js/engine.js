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
var app, stageWrap, win, titleText, client, keybar, dock, modalLayer, ctxMenu, rcToggle, oskBtn, toolsEl;
var oskExplicit = null; // null = this level's default; true/false after the player toggles. Reset on every go().
/* On-screen controls start ON only on these levels. Every other screen starts OFF. */
var OSK_DEFAULT_ON = {frmLevel0011:1, frmLevel0013:1, frmLevel0019:1};
function controlsShown(F){
  if (!F || !COARSE) return false;
  if (oskExplicit!==null) return !!oskExplicit;
  return !!OSK_DEFAULT_ON[F.name];
}
function isPlayLevel(F){ return !!(F && /^frmLevel\d{4}$/.test(F.name)); }
function updateOskButton(){
  if (!oskBtn) return;
  var touch = !!COARSE;
  if (app) app.classList.toggle("touch-ui", touch);
  /* Phones only, and only while a level is on screen. Desktop and the
     title, instructions, scores, and finished screens stay clear of it. */
  var show = touch && isPlayLevel(current);
  oskBtn.style.display = show ? "" : "none";
  oskBtn.setAttribute("aria-hidden", show ? "false" : "true");
  if (dock) dock.style.display = show ? "" : "none";
  if (!show) return;
  var on = controlsShown(current);
  oskBtn.textContent = on ? "Hide On-Screen Controls" : "Show On-Screen Controls";
  oskBtn.classList.toggle("on", on);
  oskBtn.setAttribute("aria-pressed", on ? "true" : "false");
  oskBtn.style.bottom = "";
}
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
  dock = el("div","dock",app);
  oskBtn = el("button","osk-toggle",dock); oskBtn.type="button";
  oskBtn.onclick=function(){ oskExplicit=!controlsShown(current); refreshKeybar(); };
  toolsEl = el("div","tools",dock);
  rcToggle = el("button","tool-btn rc-toggle",toolsEl); rcToggle.type="button"; rcToggle.textContent = "Right-click mode: off";
  rcToggle.onclick=function(){ G.rcArmed=!G.rcArmed; rcToggle.textContent="Right-click mode: "+(G.rcArmed?"ON (next tap)":"off"); rcToggle.classList.toggle("on",G.rcArmed); };
  updateOskButton();
  window.addEventListener("resize", fit);
  if (window.visualViewport){
    visualViewport.addEventListener("resize", fit);
    visualViewport.addEventListener("scroll", fit);
  }
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("keyup", onKeyUp, true);
  window.addEventListener("blur", stopArrowHold);
  document.addEventListener("input", onInputChar, true);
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
    if (this.form.name==="frmFinished" && this.name==="txtName"){
      e.classList.add("hs-name");
      e.setAttribute("autofocus","autofocus");
      e.setAttribute("inputmode","text");
      e.setAttribute("enterkeyhint","done");
      e.setAttribute("autocomplete","nickname");
      e.setAttribute("autocapitalize","words");
      // "Anonymous" stays fully selected until the player edits it, so typing replaces it.
      e._pristine=true;
      var selAll=function(){ try { e.select(); e.setSelectionRange(0,e.value.length); } catch(_){} };
      e.addEventListener("input",function(){ e._pristine=false; });
      e.addEventListener("focus",function(){ if (e._pristine) setTimeout(selAll,0); });
      e.addEventListener("click",function(){ if (e._pristine) setTimeout(selAll,0); });
      e.addEventListener("mouseup",function(ev){ if (e._pristine) ev.preventDefault(); }); // keep the selection after a mouse click
      var ctlForm=this.form;
      e.addEventListener("keydown",function(ev){ if (ev.key==="Enter"){ ev.preventDefault(); ctlForm.fire("picNextLevel.click"); } });
    }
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
  if (t==="TextBox" || t==="NumericUpDown") boostInputFont(e, this);
  if (t==="ListBox"){ e.innerHTML=""; var lh=(d.itemHeight||13); for (var i=0;i<this.items.length;i++){ var r=el("div","li",e); r.textContent=this.items[i]; r.style.height=lh+"px"; r.style.lineHeight=lh+"px"; } }
};
/* iOS Safari zooms the page when a focused field's font is under 16px.
   Keep the computed size at 16px and scale the field back to its design size. */
function boostInputFont(e, ctl){
  var d=ctl.def;
  var designPx = ((d.font && d.font.size) || DEFAULT_FONT.size) * PT;
  if (designPx >= 16){
    e.style.transform = "";
    e.style.transformOrigin = "";
    return;
  }
  var k = designPx / 16;
  e.style.fontSize = "16px";
  e.style.transformOrigin = "0 0";
  e.style.transform = "scale(" + k + ")";
  e.style.width = (ctl._w / k) + "px";
  e.style.height = (ctl._h / k) + "px";
}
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
FP.close = function(){ this.closed=true; if (G.clearDragTool) G.clearDragTool(this); for (var n in this.t) if (this.t[n]) this.t[n].stop(); if (this.win && this.win.parentNode) this.win.parentNode.removeChild(this.win); };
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
/* hit test in client coords (top-most visible control).
   touchPad (mobile only) enlarges listed targets without changing how they are drawn.
   An exact hit on one of those targets wins. Otherwise an expanded hit that sits in
   front of whatever was actually touched wins — the current active target first,
   then the expanded hit whose center is nearest. */
FP._zRank = function(ctl){
  var rank=0, found=1e9;
  function walk(list){ for (var i=0;i<list.length;i++){ if (list[i]===ctl) found=rank; rank++; if (list[i].children.length) walk(list[i].children); } }
  walk(this.top); return found;
};
FP._hitExact = function(px,py){
  function walk(list){ for (var i=0;i<list.length;i++){ var c=list[i]; if (!c._visible) continue; if (c.contains(px,py)){ if (c.children.length){ var r=walk(c.children); if (r) return r; } return c; } } return null; }
  return walk(this.top);
};
FP._hitExpanded = function(px,py,spec,exact){
  var names=spec.names||[], pad=spec.pad!=null?spec.pad:18, exactRank=exact?this._zRank(exact):1e9, hits=[];
  for (var i=0;i<names.length;i++){
    var c=this.c[names[i]];
    if (!c || !c.isShown() || !c._enabled) continue;
    if (this._zRank(c)>=exactRank) continue;
    var x=c.absX(), y=c.absY(), w=c._w, h=c._h;
    if (c.def.autoSize && c.e){ w=c.e.offsetWidth||w; h=c.e.offsetHeight||h; }
    if (px>=x-pad && py>=y-pad && px<x+w+pad && py<y+h+pad){
      var dx=px-(x+w/2), dy=py-(y+h/2); hits.push({c:c, d:dx*dx+dy*dy});
    }
  }
  if (!hits.length) return null;
  var active=typeof spec.active==="function"?spec.active():spec.active;
  if (active){ for (var j=0;j<hits.length;j++) if (hits[j].c.name===active) return hits[j].c; }
  hits.sort(function(a,b){ return a.d-b.d; });
  return hits[0].c;
};
FP.hit = function(px,py){
  var exact=this._hitExact(px,py);
  var spec=this.L && this.L.touchPad;
  if (!spec || !COARSE) return exact;
  if (exact && spec.names && spec.names.indexOf(exact.name)>=0) return exact;
  return this._hitExpanded(px,py,spec,exact) || exact;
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
  /* Hover levels 3, 4, 5, 7 and 12 set toolHover. A finger drag must not
     reveal or collide; only a real mouse, or the on-screen cursor/wand, does. */
  function fingerBlocked(e){ return e.pointerType && e.pointerType!=="mouse" && F.L && F.L.toolHover; }
  cl.addEventListener("pointermove",function(e){ if (modalCount) return; if (fingerBlocked(e)) return; var pt=toClient(F,e); sweep(pt, e.pointerType!=="mouse");
    if (F.lp && (Math.abs(pt.x-F.lp.x)>10||Math.abs(pt.y-F.lp.y)>10)){ clearTimeout(F.lp.id); F.lp=null; } });
  cl.addEventListener("pointerleave",function(e){ if (e.pointerType==="mouse"){ F.hover=null; F.lastPt=null; } });
  cl.addEventListener("pointerdown",function(e){
    if (modalCount) return; F.lastPointerType=e.pointerType||"mouse"; var tag=e.target.tagName; var pt=toClient(F,e);
    if (!fingerBlocked(e)) sweep(pt, e.pointerType!=="mouse");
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
    activateControl(F, t);
  });
  cl.addEventListener("contextmenu",function(e){ e.preventDefault(); if (modalCount) return; if (F.lp) return; var pt=toClient(F,e); openContext(F,F.hit(pt.x,pt.y),e.clientX,e.clientY); });
}
function activateControl(F, t){
  if (!t || t==="form" || !t._enabled) return;
  var now=Date.now();
  if (F.lastClick && F.lastClick.t===t && now-F.lastClick.time<500){
    F.lastClick=null;
    if (F.L.on && F.L.on[t.name+".dblclick"]){ F.fire(t.name+".dblclick"); return; }
  } else F.lastClick={t:t, time:now};
  F.fire(t.name+".click");
}
function actionableAt(F, x, y){
  var t=F.hit(x, y);
  if (!t || t==="form" || !t._enabled || !t.isShown()) return null;
  var on=F.L && F.L.on;
  if (!on || (!on[t.name+".click"] && !on[t.name+".dblclick"])) return null;
  return t;
}
function placeCtx(cx, cy){
  var margin=8, vp=viewportBox();
  ctxMenu.style.maxWidth="calc(100vw - 16px)";
  ctxMenu.style.display="block";
  ctxMenu.style.left=(vp.left+margin)+"px";
  ctxMenu.style.top=(vp.top+margin)+"px";
  var mw=ctxMenu.offsetWidth, mh=ctxMenu.offsetHeight;
  var minL=vp.left+margin, minT=vp.top+margin;
  var maxL=Math.max(minL, vp.left+vp.w-mw-margin);
  var maxT=Math.max(minT, vp.top+vp.h-mh-margin);
  ctxMenu.style.left=Math.min(Math.max(cx, minL), maxL)+"px";
  ctxMenu.style.top=Math.min(Math.max(cy, minT), maxT)+"px";
}
function swallowNextClick(){
  function onClick(ev){
    ev.preventDefault();
    ev.stopPropagation();
    document.removeEventListener("click", onClick, true);
  }
  document.addEventListener("click", onClick, true);
  setTimeout(function(){ document.removeEventListener("click", onClick, true); }, 800);
}
function openContext(F, target, cx, cy){
  if (!target || target==="form" || !target.def || !target.def.contextMenu) return;
  var strip=F.def.controls[target.def.contextMenu]; if (!strip||!strip.items) return;
  ctxMenu.innerHTML="";
  strip.items.forEach(function(itemName){
    var it=F.def.controls[itemName]||{};
    var b=el("div","ctx-item",ctxMenu);
    b.textContent=it.text||itemName;
    b.addEventListener("pointerup", function(ev){
      if (ev.button>0) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (b._picked) return;
      b._picked=true;
      swallowNextClick();
      hideCtx();
      F.fire(itemName+".click");
    });
    b.addEventListener("click", function(ev){ ev.preventDefault(); ev.stopPropagation(); });
  });
  placeCtx(cx, cy);
}
function hideCtx(){ ctxMenu.style.display="none"; }

/* Draggable mouse cursor / wand. Hover on toolHover levels comes only from
   this hotspot (or a real mouse). A quick tap (almost no movement) clicks the
   target under the fingertip, or under the arrow/wand tip when the finger is
   on the glyph. A drag still moves the tool. tipOnly glues the tip to the
   drag delta so grabbing the maze pad never teleports it onto a wall. */
var CURSOR_SVG = '<svg class="ptr-graphic" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><path d="M3 1.5 L3 24 L9.2 17.6 L14.2 27.2 L18.2 25.2 L13.2 15.6 L22.5 15.2 Z" fill="#ffffff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
var WAND_SVG = '<svg class="ptr-graphic" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true"><path d="M12 10 L46 46" stroke="#5c3317" stroke-width="6" stroke-linecap="round"/><path d="M12 10 L46 46" stroke="#e6c08a" stroke-width="2" stroke-linecap="round"/><path d="M8 0.5 L9.6 5.2 L14.6 5.6 L10.7 8.8 L11.8 13.8 L8 11 L4.2 13.8 L5.3 8.8 L1.4 5.6 L6.4 5.2 Z" fill="#ffe566" stroke="#b8860b" stroke-width="0.8" stroke-linejoin="round"/></svg>';
var TAP_SLOP = 10;
G.touchUI = function(){ return COARSE; };
G.mountDragTool = function(F, kind, opts){
  G.clearDragTool(F);
  if (!F || !F.clientEl || F.closed || !COARSE) return null;
  opts = opts || {};
  var wand = kind==="wand";
  var tool = document.createElement("div");
  tool.className = "ptr-tool ptr-"+(wand?"wand":"cursor")+(opts.tipOnly?" ptr-maze":"");
  tool.innerHTML = wand ? WAND_SVG : CURSOR_SVG;
  tool.setAttribute("role","img");
  tool.setAttribute("aria-label", wand ? "Magic wand" : "Mouse cursor");
  var hot = wand ? {x:8, y:2} : {x:3, y:2};
  var lift = opts.lift!=null ? opts.lift : (wand ? 36 : 28);
  tool._lift = lift;
  var grabSize = opts.grab!=null ? opts.grab : (opts.tipOnly ? 168 : (wand ? 72 : 64));
  var pad = document.createElement("div");
  pad.className = "ptr-grab";
  pad.style.width = grabSize+"px";
  pad.style.height = grabSize+"px";
  var body = wand ? {x:28, y:28} : {x:12, y:14};
  pad.style.left = (body.x - grabSize/2)+"px";
  pad.style.top = (body.y - grabSize/2)+"px";
  tool.appendChild(pad);
  tool.dataset.grab = String(grabSize);
  tool.dataset.tipOnly = opts.tipOnly ? "1" : "0";
  function place(tx, ty){
    tx = Math.max(0, Math.min(F.w-1, tx));
    ty = Math.max(0, Math.min(F.h-1, ty));
    tool.style.left = (tx-hot.x)+"px";
    tool.style.top = (ty-hot.y)+"px";
    tool._tip = {x:tx, y:ty};
    tool.dataset.tipX = String(Math.round(tx));
    tool.dataset.tipY = String(Math.round(ty));
  }
  function toolLocal(e){
    var r=tool.getBoundingClientRect();
    var lw=tool.offsetWidth||1, lh=tool.offsetHeight||1;
    var scx=r.width/lw || 1, scy=r.height/lh || 1;
    return {x:(e.clientX-r.left)/scx, y:(e.clientY-r.top)/scy};
  }
  function onGlyph(local){
    if (wand){
      var ax=8, ay=6, bx=46, by=46, dx=bx-ax, dy=by-ay, len2=dx*dx+dy*dy || 1;
      var t=Math.max(0, Math.min(1, ((local.x-ax)*dx+(local.y-ay)*dy)/len2));
      var px=ax+t*dx, py=ay+t*dy, ex=local.x-px, ey=local.y-py;
      return ex*ex+ey*ey < 15*15;
    }
    return local.x>=-4 && local.y>=-4 && local.x<=30 && local.y<=34;
  }
  function pickTapTarget(touchPt, local){
    var tip=tool._tip || touchPt;
    var atTip=actionableAt(F, tip.x, tip.y);
    var atTouch=actionableAt(F, touchPt.x, touchPt.y);
    return onGlyph(local) ? (atTip || atTouch) : (atTouch || atTip);
  }
  place(opts.x!=null ? opts.x : Math.round(F.w/2), opts.y!=null ? opts.y : Math.round(F.h-78));
  F.clientEl.appendChild(tool);
  F._dragTool = tool;
  if (opts.prime && F.sweep) F.sweep(tool._tip, false);
  var dragId=null, moved=false, sx=0, sy=0, offX=0, offY=0;
  function moveTo(e){
    var pt=toClient(F, e);
    if (opts.tipOnly) place(pt.x+offX, pt.y+offY);
    else place(pt.x, pt.y-lift);
    if (F.sweep && !F.closed) F.sweep(tool._tip, true);
  }
  tool.addEventListener("pointerdown", function(e){
    if (e.button>0) return;
    e.stopPropagation(); e.preventDefault();
    dragId=e.pointerId; moved=false; sx=e.clientX; sy=e.clientY;
    tool.classList.add("dragging");
    var cap=e.target && e.target.setPointerCapture ? e.target : tool;
    try{ cap.setPointerCapture(e.pointerId); }catch(_){}
    if (opts.tipOnly){
      var pt=toClient(F, e);
      offX=tool._tip.x-pt.x;
      offY=tool._tip.y-pt.y;
    }
  });
  tool.addEventListener("pointermove", function(e){
    if (dragId===null || e.pointerId!==dragId) return;
    e.stopPropagation(); e.preventDefault();
    if (!moved && Math.hypot(e.clientX-sx, e.clientY-sy) < TAP_SLOP) return;
    moved=true;
    moveTo(e);
  });
  function end(e){
    if (dragId===null || (e && e.pointerId!==dragId)) return;
    var wasMove=moved;
    dragId=null; moved=false; tool.classList.remove("dragging");
    if (e){ e.stopPropagation(); e.preventDefault(); }
    if (wasMove || !e || e.type==="pointercancel" || F.closed || modalCount) return;
    var target=pickTapTarget(toClient(F, e), toolLocal(e));
    if (target) activateControl(F, target);
  }
  tool.addEventListener("pointerup", end);
  tool.addEventListener("pointercancel", end);
  tool.addEventListener("contextmenu", function(e){ e.preventDefault(); e.stopPropagation(); });
  tool.addEventListener("selectstart", function(e){ e.preventDefault(); });
  return tool;
};
G.clearDragTool = function(F){
  if (!F) return;
  if (F._dragTool && F._dragTool.parentNode) F._dragTool.parentNode.removeChild(F._dragTool);
  F._dragTool=null;
};

/* ---------------- keyboard ---------------- */
var KEYMAP={" ":"Space","Spacebar":"Space","ArrowRight":"Right","ArrowLeft":"Left","ArrowUp":"Up","ArrowDown":"Down","Right":"Right","Left":"Left","Up":"Up","Down":"Down",".":"OemPeriod",">":"OemPeriod","Shift":"Shift","Enter":"Enter","Escape":"Escape"};
var pendingChar = false;
/* Desktop hold-repeat for the levels that cannot be finished on a slow OS
   key repeat. One step on keydown, then a steady step while the key stays
   down. Mobile keeps the on-screen pad's own timing. ~20ms is a full
   Level 13 crossing (117 steps) in about 2.3s, inside the 5 second clock. */
var HOLD_LEVELS = {frmLevel0013:1, frmLevel0016:1, frmLevel0019:1};
var HOLD_MS = 20;
var heldArrow = {};
var holdRaf = 0;
function keyName(k){ if (KEYMAP[k]) return KEYMAP[k]; if (k.length===1) return k.toUpperCase(); return k; }
function anyHeld(){ return heldArrow.Right || heldArrow.Left || heldArrow.Up || heldArrow.Down; }
function stopArrowHold(){
  heldArrow = {};
  if (holdRaf){ cancelAnimationFrame(holdRaf); holdRaf = 0; }
}
function desktopHold(F){
  return !COARSE && F && !F.closed && !modalCount && !dialogStack.length && HOLD_LEVELS[F.name];
}
function fireHeld(F){
  if (heldArrow.Right) F.fire("form.keydown", "Right");
  if (heldArrow.Left) F.fire("form.keydown", "Left");
  if (heldArrow.Up) F.fire("form.keydown", "Up");
  if (heldArrow.Down) F.fire("form.keydown", "Down");
}
function armArrowHold(){
  if (holdRaf) return;
  var last = 0, bank = 0;
  function frame(ts){
    holdRaf = 0;
    var F = current;
    if (!desktopHold(F) || !anyHeld()){ stopArrowHold(); return; }
    if (!last) last = ts;
    bank += ts - last;
    last = ts;
    var n = 0;
    while (bank >= HOLD_MS && n < 3){
      bank -= HOLD_MS;
      n++;
      if (!desktopHold(current)){ stopArrowHold(); return; }
      fireHeld(current);
    }
    if (bank > HOLD_MS) bank = 0;
    if (anyHeld() && desktopHold(current)) holdRaf = requestAnimationFrame(frame);
  }
  holdRaf = requestAnimationFrame(frame);
}
function onKeyDown(e){
  // iOS virtual keyboards often send Unidentified/Process. The following input event has the character.
  if (e.key==="Unidentified" || e.key==="Process"){ pendingChar=true; return; }
  pendingChar=false;
  if (modalCount){ var m=modalLayer.lastChild; if (m && m._onkey && (e.key==="Enter"||e.key==="Escape"||e.key===" ")){ e.preventDefault(); m._onkey(e.key); } return; }
  var F = dialogStack.length ? dialogStack[dialogStack.length-1] : current; if (!F) return;
  var ae=document.activeElement, inField = ae && (ae.tagName==="INPUT"||ae.tagName==="TEXTAREA");
  if (inField && !F.keyPreview) return;
  var k=keyName(e.key);
  if (F.name==="frmLevel0011" && F.vars && F.vars.started && F.vars.typeLetters && !F.vars.trapped && k==="O") e.preventDefault();
  if (/^(Space|Right|Left|Up|Down)$/.test(k)) e.preventDefault();
  if (desktopHold(F) && /^(Right|Left|Up|Down)$/.test(k)){
    if (e.repeat) return; // OS auto-repeat is too slow and would double-step
    if (heldArrow[k]) return;
    heldArrow[k] = true;
    F.fire("form.keydown", k);
    armArrowHold();
    return;
  }
  if (F.L.on && F.L.on["form.keydown"]) F.fire("form.keydown", k);
}
function onKeyUp(e){
  var k=keyName(e.key);
  if (!heldArrow[k]) return;
  heldArrow[k] = false;
  if (!anyHeld()) stopArrowHold();
}
function onInputChar(e){
  if (!pendingChar) return;
  pendingChar=false;
  var t=e.target;
  if (!t || (t.tagName!=="INPUT" && t.tagName!=="TEXTAREA")) return;
  var F = dialogStack.length ? dialogStack[dialogStack.length-1] : current;
  if (!F || !F.L || !F.L.on || !F.L.on["form.keydown"]) return;
  if (F.vars && F.vars.trapped) return;
  var data = e.data!=null ? String(e.data) : "";
  if (!data && t.value) data = t.value.charAt(t.value.length-1);
  for (var i=0;i<data.length;i++){
    var ch=data.charAt(i);
    var k = ch===" " ? "Space" : ch==="." ? "OemPeriod" : (ch.length===1 ? ch.toUpperCase() : ch);
    F.fire("form.keydown", k);
  }
}
G.pressKey = function(k){ var F=dialogStack.length?dialogStack[dialogStack.length-1]:current; if (!F||modalCount) return; F.fire("form.keydown", k); };
function focusField(el){
  if (!el || !el.focus) return;
  try{ el.focus(); if (el.setSelectionRange){ var n=el.value.length; el.setSelectionRange(n,n); } }catch(_){}
}
/* Called after the finished screen is laid out, still inside the click that
   opened it when the player came from a button. Clearing the window scale
   for this turn lets iOS Safari accept the focus and raise the keyboard;
   the next frame puts the scale back and keeps the field in view. */
G.focusNameEntry = function(input){
  if (!input || !input.focus) return;
  var win = input.closest ? input.closest(".win") : null;
  holdScale = true;
  if (win) win.style.transform = "none";
  try {
    input.focus();
    input.select();
    if (input.setSelectionRange){ var n=input.value.length; input.setSelectionRange(0, n); }
  } catch(_){}
  try { input.scrollIntoView({block:"center", inline:"nearest"}); } catch(_){}
  requestAnimationFrame(function(){
    try { input.focus(); if (input._pristine !== false){ input.select(); if (input.setSelectionRange){ var n2=input.value.length; input.setSelectionRange(0, n2); } } } catch(_){}
    holdScale = false;
    fit();
  });
};

/* iPhone Safari raises the keyboard only when focus() runs inside a tap. The name box appears right after
   the "Game Over" OK tap (or the last level's tap), so that tap focuses this invisible input first. While
   an input stays focused the keyboard stays up, and focusNameEntry then hands focus to the name box. */
var kbProxy=null;
G.primeKeyboard = function(){
  if (!COARSE) return;
  try {
    if (!kbProxy || !kbProxy.isConnected){
      kbProxy=document.createElement("input"); kbProxy.type="text"; kbProxy.tabIndex=-1;
      kbProxy.setAttribute("aria-hidden","true"); kbProxy.setAttribute("autocomplete","off"); kbProxy.setAttribute("autocapitalize","words"); kbProxy.setAttribute("enterkeyhint","done");
      kbProxy.style.cssText="position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;margin:0;pointer-events:none;";
      document.body.appendChild(kbProxy);
    }
    kbProxy.focus({preventScroll:true});
  } catch(_){}
};
function releaseKbProxy(){ if (kbProxy && document.activeElement===kbProxy) { try { kbProxy.blur(); } catch(_){} } }

/* on-screen key bar (mobile) */
function refreshKeybar(){
  keybar.innerHTML=""; var F=current;
  var showRc = !!(F && F.L && F.L.rightClick && COARSE);
  if (rcToggle) rcToggle.style.display = showRc ? "" : "none";
  if (toolsEl) toolsEl.style.display = showRc ? "" : "none";
  updateOskButton();
  if (!F){ keybar.style.display="none"; fit(); return; }
  var want = controlsShown(F) && !(F.vars && F.vars.suppressKeys);
  if (F.L.syncTools) F.L.syncTools(!!(want && COARSE));
  var keys=F.L.keys;
  if (!keys || !want){ keybar.style.display="none"; fit(); return; }
  keybar.style.display="";
  function addKey(label, k, repeat, cls){
    var b=el("button","okey"+(cls?" "+cls:""),keybar); b.type="button"; b.textContent=label; var rep=null, del=null, holding=false;
    function stop(){ holding=false; clearTimeout(del); clearInterval(rep); del=rep=null; b.classList.remove("down"); }
    b.addEventListener("pointerdown",function(e){
      var opening=false;
      if (current && current.L && current.L.prepareKey){
        var prep=current.L.prepareKey(k, e);
        if (prep && prep.focus){ opening=true; focusField(prep.focus); }
      }
      // A trap key focuses a real field from this gesture. preventDefault here would
      // swallow the click iOS needs in order to show the native keyboard.
      if (!opening) e.preventDefault();
      holding=true; b.classList.add("down");
      try{ b.setPointerCapture(e.pointerId); }catch(_){}
      G.pressKey(k);
      if (repeat){ del=setTimeout(function(){ if (!holding) return; rep=setInterval(function(){ if (holding) G.pressKey(k); },33); },250); }
    });
    b.addEventListener("click",function(e){
      if (!(current && current.L && current.L.prepareKey)) return;
      var prep=current.L.prepareKey(k, e);
      if (prep && prep.focus){ e.preventDefault(); focusField(prep.focus); }
    });
    b.addEventListener("pointerup",function(e){
      if (current && current.L && current.L.prepareKey){
        var prep=current.L.prepareKey(k, e);
        if (prep && prep.focus) focusField(prep.focus);
      }
      stop();
    });
    b.addEventListener("pointercancel",stop);
    b.addEventListener("contextmenu",function(e){ e.preventDefault(); });
    b.addEventListener("selectstart",function(e){ e.preventDefault(); });
  }
  if (keys==="letters"){
    ["QWERTYUIOP","ASDFGHJKL","ZXCVBNM."].forEach(function(row){ var r=el("div","krow",keybar); var saved=keybar; keybar=r; row.split("").forEach(function(ch){ addKey(ch, ch==="."?"OemPeriod":ch, false); }); keybar=saved; });
    var r2=el("div","krow",keybar); var sv=keybar; keybar=r2; addKey("space","Space",false,"wide"); keybar=sv;
  } else if (keys==="arrows"){
    var pad=el("div","dpad",keybar); var sv2=keybar; keybar=pad;
    addKey("\u25B2","Up",true,"k-up"); addKey("\u25C0","Left",true,"k-left"); addKey("\u25B6","Right",true,"k-right"); addKey("\u25BC","Down",true,"k-down"); keybar=sv2;
  } else if (keys==="space"){ addKey("SPACE BAR","Space",true,"wide big"); }
  fit();
}
G.refreshKeys = refreshKeybar;

/* ---------------- modal MessageBox ---------------- */
function msgbox(text, title, buttons, icon, opts){
  return new Promise(function(resolve){
    modalCount++; var ov=el("div","mb-overlay",modalLayer); var box=el("div","mb win dialog",ov);
    var tb=el("div","titlebar",box); el("span","ttext",tb).textContent=title||"";
    var body=el("div","mb-body",box); var ic=el("div","mb-icon mb-"+(icon||"info"),body); ic.textContent = icon==="question"?"?":icon==="warning"?"!":"i";
    el("div","mb-text",body).textContent=text;
    var bt=el("div","mb-buttons",box);
    function done(v){ modalCount--; ov.parentNode && ov.parentNode.removeChild(ov); resolve(v); }
    var list = buttons==="YesNo" ? ["Yes","No"] : ["OK"];
    list.forEach(function(b){ var x=el("button","mb-btn",bt); x.type="button"; x.textContent=b; x.addEventListener("click",function(){
      if (opts && opts.refocus) focusField(opts.refocus);
      if (title==="U DONE!") G.primeKeyboard(); // still inside the tap: lets the name box raise the iPhone keyboard next
      done(b);
    }); });
    var dflt = opts && opts.defaultButton; // optional: Enter/Space pick this button (Escape still picks No)
    ov._onkey=function(k){ if (dflt && (k==="Enter"||k===" ")) done(dflt); else done(buttons==="YesNo"?"No":"OK"); };
    if (!(opts && opts.keepFocus)){ var btns=bt.querySelectorAll("button"); var fb=btns[btns.length-1]; if (dflt) for (var bi=0;bi<btns.length;bi++) if (btns[bi].textContent===dflt) fb=btns[bi]; setTimeout(function(){ fb.focus(); },0); }
  });
}
G.msgbox = msgbox;

/* ---------------- navigation ---------------- */
function go(name){
  hideCtx(); stopArrowHold(); G.rcArmed=false; oskExplicit=null; if (rcToggle){ rcToggle.textContent="Right-click mode: off"; rcToggle.classList.remove("on"); }
  while (dialogStack.length) closeDialog(dialogStack[dialogStack.length-1]);
  if (current) current.close();
  if (name!=="frmFinished") releaseKbProxy();
  var F = new Form(name); current=F; window.currentForm=F;
  stageWrap.innerHTML=""; stageWrap.appendChild(F.mount());
  document.title = "Five Second FrenziE";
  F.startTimers();
  F.fire("form.load");
  refreshKeybar();
  try { if (window.Leaderboard) Leaderboard.onScreen(name, F); } catch(e){} // title-screen line under the window (sets G.belowH before fit()) and the game-over scoreboard panel
  fit();
  if (F.L && F.L.focusOnShow) F.L.focusOnShow();
  return F;
}
function showDialog(name){
  var F=new Form(name,{dialog:true}); dialogStack.push(F); modalCount; var ov=el("div","dlg-overlay",modalLayer); F.overlay=ov; ov.appendChild(F.mount()); F.startTimers(); F.fire("form.load");
  try { if (window.Leaderboard) Leaderboard.onDialog(name, F); } catch(e){} // retro scoreboard panel in the High Scores dialog
  fitDialog(F); return F;
}
function closeDialog(F){ var i=dialogStack.indexOf(F); if (i>=0) dialogStack.splice(i,1); F.close(); if (F.overlay && F.overlay.parentNode) F.overlay.parentNode.removeChild(F.overlay); }
function viewportBox(){
  var vv=window.visualViewport;
  return {
    w: vv ? vv.width : innerWidth,
    h: vv ? vv.height : innerHeight,
    top: vv ? vv.offsetTop : 0,
    left: vv ? vv.offsetLeft : 0
  };
}
var vpLock="";
var holdScale=false;
function applyViewport(){
  if (!app) return;
  var b=viewportBox();
  var key=Math.round(b.left)+","+Math.round(b.top)+","+Math.round(b.w)+","+Math.round(b.h);
  if (key===vpLock) return;
  vpLock=key;
  app.style.left=Math.round(b.left)+"px";
  app.style.top=Math.round(b.top)+"px";
  app.style.width=Math.round(b.w)+"px";
  app.style.height=Math.round(b.h)+"px";
  app.style.right="auto";
}
/* Height of the strip at the bottom kept free for the "davidvoland.com" link (0 if the link is absent). */
function siteBackReserve(){ var a=document.querySelector(".site-back"); if(!a) return 0; var r=a.getBoundingClientRect(); var vh=viewportBox().h; return r.height ? Math.max(0, Math.ceil(vh-r.top)+3) : 0; }
function fitDialog(F){ var fw=F.w+8, fh=F.h+34; var b=viewportBox(); var sc=Math.min(1.6,(b.w-16)/fw,(b.h-16-siteBackReserve())/fh); F.win.style.transform="scale("+sc+")"; F.win.style.transformOrigin="center center"; }
function exitApp(){
  if (current) current.close(); current=null; stageWrap.innerHTML=""; keybar.innerHTML=""; keybar.style.display="none";
  var d=el("div","closed",stageWrap); el("div","closed-title",d).textContent="Five Second FrenziE has closed.";
  el("div","closed-sub",d).textContent="(The original program exits here. Your top scores are saved in this browser.)";
  var b=el("button","mb-btn",d); b.textContent="Start the game again"; b.onclick=function(){ G.resetGame(); G.levelSelectVisible=false; go("frmTitlePage"); };
  G.scale=1; stageWrap.style.transform=""; stageWrap.style.width=""; stageWrap.style.height="";
  updateOskButton();
  try { if (window.Leaderboard) Leaderboard.onScreen(""); } catch(e){}
  if (rcToggle) rcToggle.style.display="none";
}
G.go=go; G.showDialog=showDialog; G.closeDialog=closeDialog; G.exitApp=exitApp;

/* ---------------- responsive scaling ---------------- */
function fit(){
  applyViewport();
  var F=current; if (!F||!F.win) return;
  var fw=F.w+8, fh=F.h+34; // frame + title bar
  var cs=getComputedStyle(app);
  var padX=(parseFloat(cs.paddingLeft)||0)+(parseFloat(cs.paddingRight)||0);
  var padY=(parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0);
  var gap=parseFloat(cs.rowGap||cs.gap)||0;
  var kbVisible=keybar.style.display!=="none";
  var kb=kbVisible ? keybar.offsetHeight : 0;
  var dockH=(dock && dock.style.display!=="none") ? dock.offsetHeight : 0;
  var gaps=gap+(kbVisible?gap:0);
  var availW=Math.max(80, app.clientWidth-padX);
  var availH=Math.max(80, app.clientHeight-padY-kb-dockH-gaps-4-(G.belowH||0)); // G.belowH: space the scoreboard footer takes under the window
  var sc=Math.min(availW/fw, availH/fh); sc=Math.min(sc, 2.2); sc=Math.max(sc,0.3);
  if (F.sizable) sc=Math.min(sc, availW/(Math.max(fw,620)));
  G.scale=sc; stageWrap.style.width=(fw*sc)+"px"; stageWrap.style.height=(fh*sc)+"px";
  if (!holdScale){ F.win.style.transform="scale("+sc+")"; F.win.style.transformOrigin="0 0"; }
  dialogStack.forEach(fitDialog);
}

window.addEventListener("DOMContentLoaded", function(){ buildShell(); go("frmTitlePage"); });
})();
