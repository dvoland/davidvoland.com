/* Level & screen logic - ported line-by-line from the original .vb files */
(function(){
"use strict";
var L = window.LOGIC = {};
function G_(){ return window.G; }
var NEXT = function(n){ return n>=20 ? "frmFinished" : "frmLevel" + String(n+1).padStart(4,"0"); };

/* standard 5-second level timers: TimerScore (+0.1s every 100ms), TimerShowTime, TimerTimeLeft, TimerGameOver */
function std(F, n, o){
  o=o||{}; var G=G_(); F.vars.count = o.count!=null?o.count:5;
  var tick={}, lbl=o.lbl||"lblQuick";
  tick.TimerScore=function(){ F.addScore(n, o.scoreStep||1); };
  tick.TimerShowTime=function(){ if (G.lives>0 && F.t.TimerTimeLeft && F.t.TimerTimeLeft.enabled) F.c.lblTime.text="Time Remaining: "+F.vars.count+" sec"; };
  tick.TimerTimeLeft=function(){ if (G.lives>0){ F.vars.count-=1; if (F.vars.count===0){
      F.t.TimerTimeLeft.enabled=false; if (o.stopShowTime && F.t.TimerShowTime) F.t.TimerShowTime.enabled=false; F.t.TimerScore.enabled=false;
      F.c[lbl].text = o.timeoutText || "Ouch. Ran out of time..."; if (F.c.lblTime) F.c.lblTime.text="Time Remaining: 0 sec";
      if (o.timeout) o.timeout(); F.red(); F.strike(); } } };
  tick.TimerGameOver=function(){ if (G.lives===0){ F.t.TimerGameOver.enabled=false; F.gameOver(n, lbl, o.gameOver); } };
  return tick;
}
function load(F){ return function(){ F.livesLabel(); }; }
function nextLevel(F,n){ return function(){ F.store(n); F.next(NEXT(n)); }; }

/* ============ Title page ============ */
L.frmTitlePage = function(F){ var G=G_();
  function play(){ var lv = F.c.numLevelSelect.visible ? F.c.numLevelSelect.value : 1; G.go("frmLevel"+String(lv).padStart(4,"0")); }
  return { touchPad:{names:["lblChooseLevel"], pad:22}, on:{
    "form.load":function(){ if (G.levelSelectVisible){ F.c.numLevelSelect.visible=true; F.c.lblShowLevelSelect.visible=true; }
      F.c.numLevelSelect.e.title="Skips to a level of your choice.\n\nNote:\nAll levels not completed will result\nin a 30 second time penalty.  This will\nincrease your total time and worsen \nyour final score."; },
    "btnPlay.mouseenter":function(){ F.c.btnHappyFace.visible=true; F.c.btnPlay.visible=false; },
    "btnGoAway.mouseenter":function(){ F.c.btnSadFace.visible=true; F.c.btnGoAway.visible=false; },
    "form.mouseenter":function(){ F.c.btnHappyFace.visible=false; F.c.btnSadFace.visible=false; F.c.btnPlay.visible=true; F.c.btnGoAway.visible=true; },
    "btnGoAway.click":function(){ G.exitApp(); }, "btnSadFace.click":function(){ G.exitApp(); },
    "btnPlay.click":play, "btnHappyFace.click":play,
    "lblChooseLevel.click":function(){ F.c.numLevelSelect.visible=true; F.c.lblShowLevelSelect.visible=true; G.levelSelectVisible=true; },
    "btnHighScores.click":function(){ G.showDialog("frmTopScores"); },
    "btnInstructions.click":function(){ G.go("frmInstructions"); }
  }};
};
/* ============ Instructions ============ */
L.frmInstructions = function(F){ var G=G_(); function start(){ G.go("frmLevel0001"); }
  return { on:{
    "btnPlay2.mouseenter":function(){ F.c.btnHappyFace2.visible=true; F.c.btnPlay2.visible=false; },
    "btnGoAway2.mouseenter":function(){ F.c.btnSadFace2.visible=true; F.c.btnGoAway2.visible=false; },
    "form.mouseenter":function(){ F.c.btnHappyFace2.visible=false; F.c.btnSadFace2.visible=false; F.c.btnPlay2.visible=true; F.c.btnGoAway2.visible=true; },
    "btnSadFace2.click":function(){ G.exitApp(); }, "btnGoAway2.click":function(){ G.exitApp(); },
    "btnPlay2.click":start, "btnHappyFace2.click":start,
    "PictureBox1.click":function(){ G.msgbox("Good! Except this was just showing you what the button looks like.\r\nClick the 'Start' button to begin the game!","Five Second FrenziE","OK","info"); },
    "btnHighScores.click":function(){ G.showDialog("frmTopScores"); },
    "btnBack.click":function(){ G.go("frmTitlePage"); }
  }};
};
/* ============ About (dialog) ============ */
L.frmAbout = function(F){ return { on:{ "btnAbout.click":function(){ G_().closeDialog(F); } } }; };
/* ============ Top Scores (dialog, Public Class mnuMain) ============ */
L.frmTopScores = function(F){ var G=G_();
  function display(list){ var items=[]; list.forEach(function(s,i){ items.push(s.name); items.push(s.scoreText+" Seconds"); if (i<4) items.push("-----------------------"); }); F.c.lstHighScores.setItems(items); }
  function buildMenu(){
    var bar=F.c.MenuStrip1.e; bar.innerHTML=""; var opt=document.createElement("span"); opt.className="menu-item"+(G.clearHS?"":" disabled"); opt.textContent="Options"; bar.appendChild(opt);
    var dd=document.createElement("div"); dd.className="menu-dd"; dd.style.display="none"; var it=document.createElement("div"); it.className="menu-dd-item"; it.textContent="Clear Local Scores"; dd.appendChild(it); bar.appendChild(dd);
    opt.addEventListener("pointerdown",function(e){ e.stopPropagation(); if (!G.clearHS) return; dd.style.display = dd.style.display==="none"?"block":"none"; });
    it.addEventListener("pointerdown",async function(e){ e.stopPropagation(); dd.style.display="none";
      var r1=await G.msgbox("Are you sure you want erase all top scores... forever?","You sure?","YesNo","question"); if (r1!=="Yes") return;
      var r2=await G.msgbox("You positive?","Really?","YesNo","question"); if (r2!=="Yes") return;
      var LB=window.Leaderboard, hasLocal=!!(LB && LB.hasLocal());
      if (G.readScoresText()===G.HS_DEFAULT && !hasLocal) await G.msgbox("There are no local scores to clear!","Five Second Frenzie - Top Scores","OK","info");
      else { G.writeScoresText(G.HS_DEFAULT); if (LB){ LB.clearLocal(); LB.refresh(); } display(G.parseScores(G.HS_DEFAULT)); G.clearHS=false; buildMenu(); await G.msgbox("Your local scores have been cleared.","Five Second Frenzie - Top Scores","OK","info"); } });
  }
  return { on:{
    "form.load":function(){ var c=F.c.MenuStrip1; c.e.classList.add("menustrip"); buildMenu(); display(G.parseScores(G.readScoresText())); },
    "btnAbout.click":function(){ G.closeDialog(F); }
  }};
};
/* ============ Finished ============ */
L.frmFinished = function(F){ var G=G_();
  return { on:{
    "form.load":function(){ var done=20-G.levelsRemaining;
      if (done>=20) F.c.lblFinished.text="Congrats!! You finished all 20 levels!!!!";
      else if (done===0) F.c.lblFinished.text="Next time, try finishing more than 0 levels!!  But in the meantime, might as well enter your name and see your score.";
      else if (done===1) F.c.lblFinished.text="Next time, try finishing more than 1 level!!  But in the meantime, might as well enter your name and see your score.";
      else F.c.lblFinished.text="Next time, try finishing more than "+done+" levels!!  But in the meantime, might as well enter your name and see your score.";
      if (G.lives<=0) F.text="Game Over!";
      if (G.lives>0 && done>=20){ F.c.picTrophie.visible=true; F.text="WHOOOOOOOO!!! NICE!!!!"; } },
    "picNextLevel.click":function(){
      if (F.c.lblSeeScore.text==="See Score!!"){ var t=F.c.txtName.text; G.playerName = (t===""||t===" ") ? "Anonymous" : t; G.go("frmFinalScore"); }
      else G.msgbox("Please enter a name that does not contain\r\n2 consecutive spaces.","Five Second Frenzie","OK","info"); }
  }, tick:{ TimerCheckName:function(){ if (F.c.txtName.text.indexOf("  ")===-1){ F.c.txtName.backColor="#000000"; if (F.c.lblSeeScore.text!=="See Score!!") F.c.lblSeeScore.text="See Score!!"; } else { F.c.txtName.backColor="#FF0000"; if (F.c.lblSeeScore.text!=="Not Acceptable!") F.c.lblSeeScore.text="Not Acceptable!"; } } },
  focusOnShow:function(){ if (G.focusNameEntry) G.focusNameEntry(F.c.txtName.e); } };
};
/* ============ Final Score ============ */
L.frmFinalScore = function(F){ var G=G_(); var rank=0;
  return { on:{
    "form.load":function(){
      F.c.lblTitle.text="Total Score Break-Down for "+G.playerName+"  !";
      F.c.lstTotalTime.setItems(G.scoreStr.slice(1));
      var tenths=0, any=false; for (var i=1;i<=20;i++){ tenths+=G.cur[i]; any=any||G.curInc[i]; }
      var livesLost=10-G.lives, pen=livesLost*20+G.levelsRemaining*30;
      var totalTime = any ? (tenths/10).toFixed(1) : "0";
      var total = (tenths+pen*10)/10, totalTxt = any ? total.toFixed(1) : String(total);
      F.c.lblShowLivesLost.text=String(livesLost); F.c.lblShowLevelsUncompleted.text=String(G.levelsRemaining);
      F.c.lblShowTotalTimeTaken.text=totalTime; F.c.lblShowPenalties.text=String(pen); F.c.lblShowTotalScore.text=totalTxt+" seconds";
      // GetOldHighScores / CompareNewAndOldHighScores / WriteNewHighScores
      var old=G.parseScores(G.readScoresText()), me={name:G.playerName, score:total, scoreText:totalTxt}, list=old.slice();
      for (var k=0;k<5;k++){ if (total<=old[k].score && (k===0 || total>old[k-1].score)){ list=old.slice(0,k).concat([me]).concat(old.slice(k,4)); rank=k+1; break; } }
      G.writeScoresText(G.scoresToText(list));
      try { if (window.Leaderboard) Leaderboard.onGameOver(G.playerName, total); } catch(e){} // adds this run to Local scores, then World submit (no-op until the Worker URL is set)
      var items=[]; list.forEach(function(s,i){ items.push(s.name); items.push(s.scoreText+" Seconds"); if(i<4) items.push("-----------------------"); });
      F.c.lstHighScores.setItems(items); },
    "btnQuit.click":function(){ G.exitApp(); },
    "btnPlayAgain.click":function(){ G.resetGame(); G.clearHS=true; G.levelSelectVisible=true; G.go("frmTitlePage"); },
    "btnAbout.click":function(){ G.showDialog("frmAbout"); }
  }, tick:{ TimerShowRank:function(){ F.t.TimerShowRank.enabled=false; var ord=["","top","2nd best","3rd best","4th best","5th best"];
      if (rank) G.msgbox("Congrats, "+G.playerName+"  ! You have the "+ord[rank]+" score!!","Five Second Frenzie - Top Scores","OK","info"); } } };
};

/* ============ Level 1: fill the space bar ============ */
L.frmLevel0001 = function(F){ var G=G_(); var c=F.c;
  function oops(){ c.lblLevel1Inst.text="Woops. You weren't supposed to click there."; F.t.TimerScore.enabled=false; F.red(); c.picNextLevel.visible=false; F.strike(); }
  return { keys:"space", on:{
    "form.load":load(F), "form.click":oops, "PictureBox1.click":oops, "ProgressBar1.click":oops, "lblLevel1Inst.click":oops, "lblLives.click":oops,
    "picNextLevel.click":nextLevel(F,1),
    "form.keydown":function(k){ if (k!=="Space") return; var pb=c.ProgressBar1;
      if (pb.value<=98) pb.value+=2;
      else if (pb.value===100){ F.t.TimerScore.enabled=false; c.lblLevel1Inst.text="Bummer. Bar too full :("; F.red(); c.picNextLevel.visible=false; F.strike(); return; }
      var v=pb.value, t=c.lblLevel1Inst;
      if (v>=1&&v<5) t.text="Well cool. Now do that again!"; else if (v>=5&&v<=9) t.text="You're actually making progress. Keep doing what your're doing!";
      else if (v===10) t.text="HINT: Level 9 is a dud"; else if (v>10&&v<=25) t.text="You're actually making progress. Keep doing what you're doing!";
      else if (v>25&&v<75) t.text="Awesome. Now fill it juuust right."; else if (v>=75&&v<95) t.text="Sweet! Be careful though..";
      else if (v>=95&&v<=99) t.text="Not too full now! Don't make it explode!"; else if (v===100) t.text="Alright. Right here is good. NOW you can click.  Only the rainbow face though, so you can continue.";
      if (v===100){ c.picNextLevel.visible=true; F.t.TimerScore.enabled=false; } }
  }, tick:{ TimerScore:function(){ F.addScore(1,5); }, Timer1:function(){ if (G.lives===0){ F.t.Timer1.enabled=false; F.gameOver(1,"lblLevel1Inst",null,true); } } } };
};
/* ============ Level 2: resize the window ============ */
L.frmLevel0002 = function(F){ var G=G_(); var c=F.c; F.vars.n1=5; F.vars.n2=5;
  function arrows(){ c.lblHurry.text="Woah.  It says not to press the arrow keys!"; F.t.Timer1.enabled=false; F.t.Timer2.enabled=false; F.t.TimerScore.enabled=false; F.red(); F.strike(); }
  return { on:{
    "form.load":load(F), "picNextLevel.click":nextLevel(F,2),
    "form.keydown":function(k){ if ((F.t.Timer1.enabled||F.t.Timer2.enabled) && /^(Right|Left|Up|Down)$/.test(k)) arrows(); },
    "picArrows.click":function(){ c.lblHurry2.text="HINT: Make EVERYTHING wider."; },
    "form.resizebegin":function(){ c.lblHurry.text="That's the way to do it!"; c.lblHurry2.text="Genius!!"; F.t.Timer1.enabled=false; F.t.Timer2.enabled=false; F.t.TimerShowTimeLeft.enabled=false; F.t.TimerScore.enabled=false;
      c.lblTime.foreColor="#808080"; F.resize(477-16, F.h); c.picNoKeyboard.visible=false; }
  }, tick:{
    Timer1:function(){ if (G.lives>0){ F.vars.n1-=1; if (F.vars.n1===-1){ F.t.Timer1.enabled=false; F.t.Timer2.enabled=true; c.lblHurry.text="You fail. I'll give you 5 more seconds though."; c.lblPssst.visible=true; } } },
    Timer2:function(){ if (G.lives>0){ F.vars.n2-=1; if (F.vars.n2===0){ F.t.Timer2.enabled=false; F.t.TimerScore.enabled=false; c.lblHurry.text="Ouch. Ran out of time..."; c.lblTime.text="Time Remaining: 0 sec"; F.red(); F.strike(); } } },
    TimerShowTimeLeft:function(){ if (G.lives>0){ if (F.t.Timer1.enabled) c.lblTime.text="Time Remaining: "+F.vars.n1+" sec"; else if (F.t.Timer2.enabled) c.lblTime.text="Time Remaining: "+F.vars.n2+" sec"; } },
    TimerGameOver:function(){ if (G.lives===0){ F.t.TimerGameOver.enabled=false; F.gameOver(2,"lblHurry"); } },
    TimerScore:function(){ F.addScore(2,1); }
  }};
};
/* ============ Level 3: find the red circle (hover reveals shapes) ============ */
L.frmLevel0003 = function(F){ var G=G_(); var c=F.c;
  var shapes=["picBlueRectangle","picGreenDiamond","picLightBlueSquare","picOrangeCircle","picStrangeShape","picYellowTriangle","picRedCircle"];
  var covers=["picShowBlue","picShowGreen","picShowLightBlue","picShowOrange","picShowWeird","picShowYellow","picShowRedCircle"];
  function wrong(msg, keep){ c.lblQuick.text=msg; F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; F.red(); F.hide(shapes.concat(covers).concat(["picNextLevel"])); c[keep].visible=true; F.strike(); }
  var on={ "form.load":function(){ var r=Math.floor(3*Math.random())+1;
      if (r===2){ [c.picNextLevel,c.picShowRedCircle,c.picRedCircle].forEach(function(x){x.loc(33,133);}); c.picShowOrange.loc(4,37); c.picOrangeCircle.loc(4,37); }
      else if (r===3){ [c.picNextLevel,c.picShowRedCircle,c.picRedCircle].forEach(function(x){x.loc(41,213);}); c.picShowGreen.loc(12,25); c.picGreenDiamond.loc(12,25); }
      F.livesLabel(); },
    "picRedCircle.click":function(){ c.lblQuick.text="Oh Baby!"; c.lblTime.foreColor="#808080"; c.picRedCircle.visible=false; c.picNextLevel.visible=true; F.hide(covers.slice(0,6).concat(shapes.slice(0,6))); F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; },
    "picLightBlueSquare.click":function(){ wrong("That's not a red circle...","picLightBlueSquare"); },
    "picOrangeCircle.click":function(){ wrong("Wrong. That circle was orange.","picOrangeCircle"); },
    "picBlueRectangle.click":function(){ wrong("Nope. Do you not know your shapes?","picBlueRectangle"); },
    "picYellowTriangle.click":function(){ wrong("Um... that would be a triangle.","picYellowTriangle"); },
    "picStrangeShape.click":function(){ wrong("Close. IT IS red. But it's not a circle.","picStrangeShape"); },
    "picGreenDiamond.click":function(){ wrong("That's definitely not a red circle.","picGreenDiamond"); },
    "picNextLevel.click":nextLevel(F,3),
    "form.mouseenter":function(){ if (F.t.TimerTimeLeft.enabled){ F.show(covers); F.hide(shapes); } } };
  covers.forEach(function(cv,i){ on[cv+".mouseenter"]=function(){ c[cv].visible=false; c[shapes[i]].visible=true; }; });
  var tick=std(F,3,{stopShowTime:true, timeout:function(){ F.hide(shapes.concat(covers).concat(["picNextLevel"])); }, gameOver:function(){ F.hide(shapes.concat(covers).concat(["picNextLevel"])); }});
  return {toolHover:true, on:on,tick:tick, syncTools:function(on){
    if (on && G.touchUI()) G.mountDragTool(F,"cursor",{lift:30, grab:48});
    else G.clearDragTool(F);
  }};
};
/* ============ Level 4: mouse maze ============ */
L.frmLevel0004 = function(F){ var G=G_(); var c=F.c;
  var tick=std(F,4,{lbl:"lblGo", stopShowTime:true, timeout:function(){ c.picNextLevel.visible=false; }});
  tick.TimerTimeLeft=(function(orig){ return function(){ if (G.lives>0){ F.vars.count-=1; if (F.vars.count===0){ F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.t.TimerScore.enabled=false; c.lblGo.text="Ouch. Ran out of time..."; c.lblTime.text="Time Remaining: 0 sec"; c.picNextLevel.visible=false; F.backColor="#FF0000"; F.strike(); } } }; })();
  tick.TimerGameOver=function(){ if (G.lives===0){ F.t.TimerGameOver.enabled=false; F.store(4); G.levelsRemaining+=1; c.lblGo.text=":("; c.btnStart.text=":("; F.t.TimerScore.enabled=false; c.lblBlankBlack.backColor="#FF0000"; G.msgbox("Game Over","U DONE!","OK","warning").then(function(){ G.go("frmFinished"); }); } };
  return { on:{
    "form.load":load(F),
    "form.mouseenter":function(){ if (F.t.TimerTimeLeft.enabled){ c.lblGo.text="Fail. You touched the blue!!"; F.backColor="#FF0000"; c.picNextLevel.visible=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; F.strike(); } },
    "btnStart.click":function(){ c.lblTime.visible=true; c.lblBlankBlack.visible=false; c.btnStart.backColor="#FF0000"; c.btnStart.text="Don't touch Blue!"; F.t.TimerTimeLeft.enabled=true; F.t.TimerScore.enabled=true;
      if (G.refreshKeys) G.refreshKeys(); },
    "picNextLevel.click":nextLevel(F,4),
    "Label6.mouseenter":function(){ c.lblGo.text="Nice!"; F.backColor="#32CD32"; c.lblTime.foreColor="#808080"; F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.t.TimerScore.enabled=false; c.picNextLevel.visible=true; }
  }, tick:tick, toolHover:true, syncTools:function(show){
    var maze=F.t.TimerTimeLeft && F.t.TimerTimeLeft.enabled;
    if (show && maze && !F._dragTool){
      // Label7 is the black Start shaft: x 52–97, y 10–114. The 32×32 cursor
      // is drawn at (tipX-3, tipY-2), so tip (62, 52) puts the whole glyph at
      // (59, 50)–(91, 82): inside the shaft, and below the Begin button (y 33).
      // grab is an invisible pad; tipOnly collision uses only the arrow tip.
      G.mountDragTool(F,"cursor",{x:62, y:52, tipOnly:true, grab:168, prime:true});
    } else if (!show || !maze) G.clearDragTool(F);
  } };
};
/* ============ Level 5: color strobe memory ============ */
L.frmLevel0005 = function(F){ var G=G_(); var c=F.c; F.vars.sc=0; F.vars.sd=3;
  var tick=std(F,5,{lbl:"lblInstructions", timeout:function(){ c.lblInstructions.foreColor="#000000"; c.picNextLevel.visible=false; }});
  tick.TimerTimeLeft=function(){ if (G.lives>0){ F.vars.count-=1; if (F.vars.count===0){ F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; c.lblInstructions.foreColor="#000000"; c.lblInstructions.text="Ouch. Ran out of time..."; c.lblTime.text="Time Remaining: 0 sec"; c.picNextLevel.visible=false; F.backColor="#FF0000"; F.strike(); } } };
  tick.TimerGameOver=function(){ if (G.lives===0){ F.t.TimerGameOver.enabled=false; F.gameOver(5,"lblInstructions"); } };
  tick.TimerStrobe=function(){ if (F.vars.sd>0){ var cols=["#FF0000","#008000","#FF4500","#0000FF"]; F.backColor=cols[F.vars.sc]; F.vars.sc = F.vars.sc===3?0:F.vars.sc+1; }
    else if (F.vars.sd===0){ F.t.TimerStrobe.enabled=false; F.t.TimerStrobeDuration.enabled=false; F.t.TimerTimeLeft.enabled=true; F.t.TimerScore.enabled=true; F.backColor="#000000";
      c.lblInstructions.loc(12,229); c.lblInstructions.text="Quick! What 4 colors did you see?"; c.lblInstructions.visible=true;
      F.show(["btnWrong1","btnWrong2","btnWrong3","btnWrong4","btnOption1","btnOption2","btnOption3","btnOption4","lblTime"]); } };
  tick.TimerStrobeDuration=function(){ F.vars.sd-=1; };
  function wrongOpt(){ c.lblInstructions.foreColor="#000000"; c.lblInstructions.text="Wrong Choice :("; F.backColor="#FF0000"; c.picNextLevel.visible=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; F.strike(); }
  function reCover(){ if (F.t.TimerTimeLeft.enabled) F.show(["btnWrong1","btnWrong2","btnWrong3","btnWrong4"]); }
  var on={ "form.load":function(){ F.livesLabel(); var r=Math.floor(4*Math.random())+1, A=[12,12],B=[270,12],C=[12,252],D=[270,252];
      var lay={1:[A,B,C,D],2:[B,C,D,A],3:[C,D,A,B],4:[D,A,B,C]}[r]; c.btnOption1.loc(lay[0][0],lay[0][1]); c.btnOption2.loc(lay[1][0],lay[1][1]); c.picNextLevel.loc(lay[1][0],lay[1][1]); c.btnOption3.loc(lay[2][0],lay[2][1]); c.btnOption4.loc(lay[3][0],lay[3][1]); },
    "btnStart.click":function(){ F.t.TimerStrobe.enabled=true; F.t.TimerStrobeDuration.enabled=true; c.btnStart.visible=false; c.lblInstructions.visible=false; },
    "btnOption2.click":function(){ c.lblInstructions.text="Hellz yeah! Those were the ones!"; c.btnOption2.visible=false; c.picNextLevel.visible=true; c.lblTime.foreColor="#808080"; F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.t.TimerScore.enabled=false; F.setEnabled(["btnOption1","btnOption3","btnOption4","btnWrong1","btnWrong2","btnWrong3","btnWrong4"],false); },
    "btnOption1.click":wrongOpt, "btnOption3.click":wrongOpt, "btnOption4.click":wrongOpt,
    "picNextLevel.click":nextLevel(F,5), "form.mouseenter":reCover, "lblInstructions.mouseenter":reCover };
  [1,2,3,4].forEach(function(i){ on["btnWrong"+i+".mouseenter"]=function(){ c["btnWrong"+i].visible=false; }; });
  return {toolHover:true, on:on,tick:tick, syncTools:function(on){
    if (on && G.touchUI()) G.mountDragTool(F,"wand",{lift:36, grab:72});
    else G.clearDragTool(F);
  }};
};
/* ============ Level 6: Abra (the dud level) ============ */
L.frmLevel0006 = function(F){ var G=G_(); var c=F.c; F.vars.abra=9;
  var tick=std(F,6,{timeout:function(){ F.hide(["picAbra","picPokeBall","picOpenPokeBall"]); }, gameOver:function(){ F.hide(["picAbra","picPokeBall","picOpenPokeBall"]); }});
  tick.TimerAbraGone=async function(){ F.vars.abra-=1; if (F.vars.abra===0){ F.text="Level 6 - Well that was a waste of a level..."; c.lblQuick.text="Nevermind.. I don't think it's coming back. Maybe we'll see it later though..."; F.store(6); F.t.TimerScore.enabled=false;
      await G.msgbox("So it looks like Abra is pretty much gone.  Oh well. just click 'OK' to go to the next level...","You're off the hook this time...","OK","info"); G.go("frmLevel0007"); } };
  return { on:{ "form.load":load(F),
    "picAbra.mouseenter":function(){ c.picAbra.visible=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.t.TimerScore.enabled=false; c.lblTime.text="Time Remaining: idk"; c.lblQuick.text="Bummer. Abra teleported away before you could catch it. But wait! It might come back!"; F.t.TimerAbraGone.enabled=true; },
    "picPokeBall.click":function(){ c.picAbra.visible=true; c.picPokeBall.visible=false; c.picOpenPokeBall.visible=true; c.lblQuick.text="Woah! Abra appeared! Hurry!! Click on it to catch it!!"; }
  }, tick:tick };
};
/* ============ Level 7: which button goes to Level 8 ============ */
L.frmLevel0007 = function(F){ var G=G_(); var c=F.c; var all=[]; for (var i=1;i<=18;i++) all.push("btn"+i); F.vars.redColor=true;
  function wrong(){ c.lblQuick.text = F.vars.redColor ? "Ouch.. Wrong Button!" : "Haha! just cuz it turned red doesn't mean its the right one. Wrong button!"; F.red(); c.btn8.visible=true; c.picNextLevel.visible=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; F.strike(); }
  var tick=std(F,7,{timeout:function(){ c.picNextLevel.visible=false; c.btn8.visible=true; }, gameOver:function(){ c.btnOK.visible=false; F.show(all); }});
  var on={ "form.load":load(F),
    "btn8.mouseenter":function(){ c.btn8.foreColor="#90EE90"; }, "btn4.mouseenter":function(){ c.btn4.foreColor="#FF0000"; }, "btn17.mouseenter":function(){ c.btn17.foreColor="#FF0000"; }, "btn2.mouseenter":function(){ c.btn2.foreColor="#FF0000"; },
    "form.mouseenter":function(){ ["btn8","btn4","btn17","btn2"].forEach(function(n){ c[n].foreColor="#000000"; }); },
    "btnOK.click":function(){ c.lblTime.visible=true; c.btnOK.visible=false; F.t.TimerShowTime.enabled=true; F.t.TimerTimeLeft.enabled=true; F.t.TimerScore.enabled=true; F.show(all); },
    "btn8.click":function(){ c.lblQuick.text="Shoop da Wooop!"; c.lblTime.foreColor="#808080"; c.picNextLevel.visible=true; c.btn8.visible=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.t.TimerScore.enabled=false; F.setEnabled(all.filter(function(n){return n!=="btn8";}),false); },
    "picNextLevel.click":nextLevel(F,7) };
  all.forEach(function(n){ if (n!=="btn8") on[n+".click"]=function(){ if (n==="btn2"||n==="btn4"||n==="btn17") F.vars.redColor=false; wrong(); }; });
  return {toolHover:true, on:on,tick:tick, syncTools:function(show){
    if (show && G.touchUI()) G.mountDragTool(F,"wand",{lift:36, grab:72});
    else G.clearDragTool(F);
  }};
};
/* ============ Level 8: the tiny "9" ============ */
L.frmLevel0008 = function(F){ var G=G_(); var c=F.c; F.vars.until=2;
  var tick=std(F,8,{timeout:function(){ c.picNextLevel.visible=false; c.lblClick9.visible=false; }, gameOver:function(){ c.lblClick9.visible=false; c.picNextLevel.visible=false; c.btnOK.text="Bummer."; }});
  tick.TimerUntilClockStarts=function(){ F.vars.until-=1; if (F.vars.until===0){ F.t.TimerUntilClockStarts.enabled=false; F.t.TimerTimeLeft.enabled=true; c.lblTime.visible=true; } };
  return { on:{ "form.load":load(F),
    "lblClick9.mouseenter":function(){ c.lblClick9.foreColor="#FFA500"; }, "lblQuick.mouseenter":function(){ c.lblClick9.foreColor="#FFFFFF"; },
    "lblClick9.click":function(){ c.picNextLevel.visible=true; c.btnOK.text="Aww yeah!"; c.lblTime.foreColor="#808080"; ["TimerUntilClockStarts","TimerTimeLeft","TimerShowTime","TimerScore"].forEach(function(t){F.t[t].enabled=false;}); c.btnOK.enabled=false; },
    "btnOK.click":function(){ F.red(); c.lblQuick.text="That's not the thing that goes to Level 9!!"; c.btnOK.text="Well Snap!"; c.picNextLevel.visible=false; c.lblClick9.visible=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerUntilClockStarts.enabled=false; F.t.TimerScore.enabled=false; F.strike(); },
    "picNextLevel.click":nextLevel(F,8)
  }, tick:tick, touchPad:{names:["lblClick9"], pad:20} };
};
/* ============ Level 9: the dud bomb (right-click "Change to Yes") ============ */
L.frmLevel0009 = function(F){ var G=G_(); var c=F.c; F.vars.n2=9; F.vars.fuze=1;
  var tick=std(F,9,{gameOver:function(){ F.hide(["picNextLevel","picCoverFuse","picBombFuse","picBomb"]); }});
  tick.TimerTimeLeft=function(){ if (G.lives>0){ F.vars.count-=1; if (F.vars.count===0){ F.t.TimerTimeLeft.enabled=false; F.t.TimerDud.enabled=true; F.t.TimerFlashingFuze.enabled=true; c.lblQuick.text="Uh oh..."; c.lblCount.visible=true; c.picBombFuse.visible=true; } } };
  tick.TimerShowTime=function(){ if (G.lives>0 && F.t.TimerDud.enabled) c.lblCount.text=String(F.vars.n2); };
  tick.TimerDud=function(){ F.vars.n2-=1; var n=F.vars.n2; var pos={8:[190,64],7:[187,66],6:[185,68],5:[183,70],4:[181,70],3:[178,70],2:[175,73],1:[173,75]};
    if (pos[n]){ c.picBombFuse.loc(pos[n][0],pos[n][1]); c.picCoverFuse.loc(pos[n][0],pos[n][1]); }
    if (n===8) c.lblQuick.text="If the bomb goes off you lose!"; else if (n===2) c.lblQuick.text="Time is almost out!!";
    else if (n===-1){ c.piccoverfuseBIG.visible=true; c.lblQuick.text="AHHHHH!"; c.lblCount.visible=false; c.picBombFuse.visible=false; F.t.TimerFlashingFuze.enabled=false; c.picCoverFuse.visible=true; }
    else if (n===-4) c.lblQuick.text="..."; else if (n===-8) c.lblQuick.text="Whoo! It's a dud!"; else if (n===-10){ c.lblQuick.text="It's your lucky day!"; c.btnClick.text="Yes"; } };
  tick.TimerFlashingFuze=function(){ if (F.vars.fuze===1){ c.picBombFuse.visible=true; F.vars.fuze=0; } else { c.picBombFuse.visible=false; F.vars.fuze=1; } };
  function boom(msg, big){ F.red(); c.lblQuick.text=msg; ["TimerDud","TimerFlashingFuze","TimerTimeLeft","TimerScore"].forEach(function(t){F.t[t].enabled=false;}); F.hide(["picNextLevel","picBombFuse","picBomb","lblCount","picCoverFuse"]); if (big) c.piccoverfuseBIG.visible=false; F.strike(); }
  return { rightClick:true, on:{ "form.load":load(F), "picNextLevel.click":nextLevel(F,9),
    "btnClick.click":function(){ if (c.btnClick.text==="No") boom("Don't click the button that says 'no' either.",true);
      else if (c.btnClick.text==="Yes"){ c.picNextLevel.visible=true; c.picCoverFuse.visible=false; c.piccoverfuseBIG.visible=false; c.picBombFuse.visible=false; ["TimerFlashingFuze","TimerTimeLeft","TimerShowTime","TimerDud","TimerScore"].forEach(function(t){F.t[t].enabled=false;}); c.lblQuick.text="It's your lucky day!"; } },
    "lblCount.click":function(){ boom("You were specifically told not to click that..",false); },
    "picBomb.click":function(){ boom("You were specifically told not to click that..",true); },
    "picBombFuse.click":function(){ boom("Now why would you touch that? That's hot!",false); },
    "picCoverFuse.click":function(){ boom("Now why would you touch that? That's hot!",false); },
    "ChangeToYesToolStripMenuItem.click":function(){ c.btnClick.text="Yes"; }
  }, tick:tick };
};
/* ============ Level 10: shoot the planets left to right ============ */
L.frmLevel0010 = function(F){ var G=G_(); var c=F.c; F.vars.order=0; var planets=["picPlanet1","picPlanet2","picPlanet3","picPlanet4","picPlanet5"];
  function bad(n){ F.red(); c.lblQuick.text="That wasn't the right order!"; F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; c[n].visible=false; F.strike(); }
  var tick=std(F,10,{timeout:function(){ F.hide(planets.concat(["picNextLevel","picMoon"])); }, gameOver:function(){ F.hide(planets.concat(["picNextLevel","picMoon"])); }});
  var need=[0,1,3,6,10], add=[1,2,3,4];
  var on={ "form.load":load(F), "picNextLevel.click":nextLevel(F,10),
    "picMoon.click":function(){ F.red(); c.lblQuick.text="The moon isn't a planet!!"; F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; c.picMoon.visible=false; F.strike(); } };
  planets.forEach(function(p,i){ on[p+".click"]=function(){ if (F.vars.order===need[i]){ if (i<4){ F.vars.order+=add[i]; c[p].visible=false; } else { c.lblQuick.text="Schweeeet!"; c.picNextLevel.visible=true; c.picPlanet5.visible=false; c.lblTime.foreColor="#808080"; F.t.TimerShowTime.enabled=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; c.picMoon.enabled=false; } } else bad(p); }; });
  return {on:on,tick:tick};
};
/* ============ Level 11: retype "this joke." ============ */
L.frmLevel0011 = function(F){ var G=G_(); var c=F.c; F.vars.typeLetters=true; F.vars.j=0; F.vars.started=false;
  var JOKE="Once upon a time, there were two penguins cleaning themselves in the Arctic.  Unfortunately, in the midst of soaping up, one penguin dropped his bar of soap.  Bummer.  So, to be polite, he said, 'Fellow penguin, could you please pick up my bar of soap for me?  It seems to have slipped right out of my hands.'  The other penguin, trying to be funny, started things off with long, devilish smile.  After a long pause, he said, 'What do I look like??! A chair??'  HAHAHAHAHAHAHAHAHAHA";
  function bad(msg){ F.red(); c.lblQuick.text=msg; F.t.TimerScore.enabled=false; F.strike(); }
  var seq=[["H",0,1,"lblLetterH"],["I",1,2,"lblLetterI"],["S",3,3,"lblLetterS"],["Space",6,4,"lblSpace"],["J",10,5,"lblLetterJ"],["O",15,6,"lblLetterO"],["K",21,7,"lblLetterK"],["E",28,8,"lblLetterE"]];
  function beginTrapField(){
    var te=c.txtType.e;
    if (!F.vars.trapped){
      F.vars.trapped=true; F.vars.suppressKeys=true;
      c.lblJoke.visible=false; c.btnFinished.visible=true;
      c.txtType.visible=true; c.txtType.text="O";
      te.setAttribute("autocomplete","off"); te.setAttribute("autocapitalize","none");
      te.setAttribute("autocorrect","off"); te.setAttribute("enterkeyhint","done"); te.setAttribute("inputmode","text");
      if (!te._trapBound){
        te._trapBound=true;
        te.addEventListener("input", function(){ c.txtType._text=te.value; });
        te.addEventListener("keydown", function(ev){ if (ev.key==="Unidentified" || ev.key==="Process") ev.stopPropagation(); });
      }
      var kb=document.querySelector(".keybar"); if (kb) kb.style.display="none";
      // Rebuild after the tap's click so iOS still has the button gesture to open the keyboard.
      setTimeout(function(){ if (!F.closed && G.refreshKeys) G.refreshKeys(); }, 0);
    }
    return te;
  }
  return { keys:"letters",
    prepareKey:function(k){
      if (k==="O" && F.vars.started && (F.vars.typeLetters || F.vars.trapped)) return {focus:beginTrapField()};
    },
    on:{ "form.load":load(F), "picNextLevel.click":nextLevel(F,11),
    "form.keydown":async function(k){
      if (!F.vars.started){ if (k==="Space"||k==="Enter") F.fire("btnOK.click"); return; } // btnOK has keyboard focus until clicked
      if (k==="O" && F.vars.typeLetters && !F.vars.trapMessaged){
        var te=beginTrapField(); F.vars.trapMessaged=true;
        try{ te.focus(); if (te.setSelectionRange){ var n=te.value.length; te.setSelectionRange(n,n); } }catch(_){}
        await G.msgbox("Good start! Now just click the 'Finished Typing!'\r\nbutton when you think you're done.","5 Second Frenzie!!","OK","info",{keepFocus:true, refocus:te});
        try{ te.focus(); if (te.setSelectionRange){ var n2=te.value.length; te.setSelectionRange(n2,n2); } }catch(_){}
        return;
      }
      if (F.vars.trapped) return;
      if (c.txtType.visible && document.activeElement===c.txtType.e) return;
      if (F.vars.typeLetters){
        if (k==="T"){ F.vars.typeLetters=false; c.lblBlankBlack.visible=true; c.lblLetterT.visible=true; c.lblQuick.text="Thataway! Keep going!"; }
        else if (k==="Shift"){ }
        else { c.lblJoke.text=""; bad("Ouch. That's not the letter you wanna start typing with"); }
      } else {
        for (var i=0;i<seq.length;i++){ if (k===seq[i][0] && F.vars.j===seq[i][1]){ c[seq[i][3]].visible=true; F.vars.j+=seq[i][2]; return; } }
        if (k==="OemPeriod" && F.vars.j===36){ c.lblQuick.text="Well done!!"; c.picNextLevel.visible=true; c.lblPeriod.visible=true; F.t.TimerScore.enabled=false; return; }
        if (!c.picNextLevel.visible){ c.lblJoke.text=""; bad("Ouch. Not the right letter :("); }
      } },
    "btnOK.click":function(){ c.btnOK.visible=false; F.vars.started=true; F.t.TimerScore.enabled=true; c.lblQuick.text="Now, from memory, simply start re-typing this joke."; },
    "btnFinished.click":function(){ var t=c.txtType.e.value;
      if (t===JOKE) bad("You actually typed that exactly right!! You still get a strike tho :P");
      else if (t==="this joke.") bad("Clever! You're on the right track. You still get a strike tho :P\r\nNext time, try that right when you're done reading.");
      else bad("That wasn't quite right. Try again!"); }
  }, tick:{ TimerScore:function(){ F.addScore(11,1); }, TimerGameOver:function(){ if (G.lives===0){ F.t.TimerGameOver.enabled=false; F.gameOver(11,"lblQuick",function(){ c.picNextLevel.visible=false; c.btnOK.text="Nooooo!"; c.lblJoke.text="Hint: Try not doing that again."; }); } } } };
};
/* ============ Level 12: rainbow hover - DOUBLE CLICK THE RED L ============ */
L.frmLevel0012 = function(F){ var G=G_(); var c=F.c;
  var letters=["lbl1D","lbl2O","lbl3U","lbl4B","lbl5L","lbl6E","lbl7C","lbl8L","lbl9I","lbl10C","lbl11K","lbl12T","lbl13H","lbl14E","lbl15R","lbl16E","lbl17D","lbl18L"];
  function L_(a){ return a.map(function(n){ return letters[n-1]; }); }
  var tick=std(F,12,{timeout:function(){ F.hide(letters.concat(["picNextLevel","lblClick"])); }, gameOver:function(){ F.hide(letters.concat(["picNextLevel","lblClick"])); }});
  var bands={ lblRed:[[1,8,15],[2,4,5,6,7,11,12,13,14,18]], lblOrange:[[2,9,16],[1,3,6,7,8,13,14,15]], lblYellow:[[3,10,17],[2,4,7,8,9,14,15,16]], lblGreen:[[4,11,18],[1,2,3,8,9,10,15,16,17]],
    lblBlue:[[5,12],[2,3,4,9,10,11,16,17,18]], lblIndigo:[[6,13],[3,4,5,10,11,12,17,18]], lblViolet:[[7,14],[1,4,5,6,11,12,13,18]] };
  var on={ "form.load":load(F), "picNextLevel.click":nextLevel(F,12),
    "form.mouseenter":function(){ if (F.t.TimerTimeLeft.enabled){ F.hide(letters); c.lblClick.visible=true; } else F.hide(letters.filter(function(n){return n!=="lbl8L";})); },
    "lblClick.mouseenter":function(){ c.lblClick.visible=false; c.lbl8L.visible=true; },
    "lbl8L.dblclick":function(){ c.lblQuick.text="Snazzy!"; c.picNextLevel.visible=true; c.lblTime.foreColor="#808080"; F.t.TimerShowTime.enabled=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; c.lbl8L.visible=true; } };
  Object.keys(bands).forEach(function(b){ on[b+".mouseenter"]=function(){ F.show(L_(bands[b][0])); if (F.t.TimerTimeLeft.enabled) F.hide(L_(bands[b][1])); }; });
  return {toolHover:true, on:on,tick:tick, syncTools:function(on){
    if (on && G.touchUI()) G.mountDragTool(F,"wand",{lift:36, grab:72});
    else G.clearDragTool(F);
  }};
};
/* ============ Level 13: just drive away ============ */
L.frmLevel0013 = function(F){ var G=G_(); var c=F.c; F.vars.x=12; F.vars.mv=true;
  var tick=std(F,13,{timeout:function(){ c.picNextLevel.visible=false; }, gameOver:function(){ c.picNextLevel.visible=false; }});
  function bad(m){ F.red(); c.lblQuick.text=m; F.t.TimerScore.enabled=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.strike(); }
  return { keys:"arrows", on:{ "form.load":load(F), "picNextLevel.click":nextLevel(F,13),
    "form.keydown":function(k){
      if (F.vars.mv && k==="Right"){ F.vars.x+=5; c.picCar.loc(F.vars.x,159); if (F.vars.x>=595){ F.vars.mv=false; c.lblQuick.text="Now That's Speedy!"; c.picNextLevel.visible=true; c.lblTime.foreColor="#808080"; F.t.TimerShowTime.enabled=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; } }
      if (k==="Up") bad("Although it would be cool if cars could fly.. it turns out they don't.");
      if (k==="Down") bad("Most cars can't dig tunnels without some soft of special equipment...");
      if (k==="Left") bad("Why would you try to drive backwards??"); }
  }, tick:tick };
};
/* ============ Level 14: shoot the blinking moon ============ */
L.frmLevel0014 = function(F){ var G=G_(); var c=F.c; F.vars.blink=0; F.vars.sp=0;
  var tick=std(F,14,{timeoutText:"Ouch. Ran out of time. You didn't shoot fast enough!", timeout:function(){ F.t.TimerBlinkingMoon.enabled=false; c.picMoon.visible=false; }, gameOver:function(){ F.t.TimerBlinkingMoon.enabled=false; c.picMoon.visible=false; }});
  tick.TimerBlinkingMoon=function(){ if (F.vars.sp===0){ c.picMoon.visible=false; F.vars.sp=1; } else { c.picMoon.visible=true; F.vars.sp=0; } };
  return { on:{ "form.load":load(F), "picNextLevel.click":nextLevel(F,14),
    "picMoon.click":function(){ var t=F.t.TimerBlinkingMoon;
      if (F.vars.blink<4){ F.vars.blink+=1; t.enabled=true;
        if (F.vars.blink===1){ t.interval=550; c.lblQuick.text="You gotta shoot faster!!"; } else if (F.vars.blink===2){ t.interval=300; c.lblQuick.text="ITS ALMOST GONE! SHOOT FASTER!"; } else if (F.vars.blink===3){ t.interval=100; c.lblQuick.text="ALMOST THERE! FASTER!!!"; } }
      else { t.enabled=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.t.TimerScore.enabled=false; c.picMoon.visible=false; c.picNextLevel.visible=true; c.lblQuick.text="Yah yah! You got that thing good!"; c.lblTime.foreColor="#808080"; } }
  }, tick:tick };
};
/* ============ Level 15: X-ray John's lunch ============ */
L.frmLevel0015 = function(F){ var G=G_(); var c=F.c; var v=F.vars; v.mv=true; v.x=15; v.y=70; v.x2=10; v.y2=50; v.begin=0;
  var btns=["btnBurger","btnCake","btnChicken","btnFish","btnFood","btnIceCream","btnLunch","btnNoodles","btnNothing","btnPizza","btnShoes","btnSoup"];
  var tick=std(F,15,{timeoutText:"Ouch. Ran out of time.", timeout:function(){ c.lblQuick.backColor="#FF0000"; c.picAngryFace.visible=true; c.lblOrange.visible=true; },
    gameOver:function(){ F.t.TimerBegin.enabled=false; c.picAngryFace.visible=true; c.lblOrange.visible=true; c.picXRay.visible=false; c.lblXRay.visible=false; c.lblQuick.backColor="#FF0000"; }});
  tick.TimerBegin=function(){ v.begin+=1; if (v.begin===7){ F.t.TimerBegin.enabled=false; c.lblTime.visible=true; F.t.TimerTimeLeft.enabled=true; F.t.TimerScore.enabled=true; c.lblXRay.visible=false; c.picXRay.visible=false; c.lblQuick.text="Hurry! What did John have for lunch??"; F.show(btns); } };
  function strike(){ F.red(); c.picAngryFace.visible=true; c.lblOrange.visible=true; c.lblQuick.text="Nope. That is not what John had for lunch."; c.lblQuick.backColor="#FF0000"; F.t.TimerScore.enabled=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.strike(); }
  var on={ "form.load":load(F), "picNextLevel.click":nextLevel(F,15),
    "form.keydown":function(k){ if (!v.mv) return;
      if (k==="Right"){ v.x=Math.min(320,v.x+5); v.x2=Math.min(315,v.x2+5); } else if (k==="Left"){ v.x=Math.max(10,v.x-5); v.x2=Math.max(5,v.x2-5); }
      else if (k==="Up"){ v.y=Math.max(60,v.y-5); v.y2=Math.max(40,v.y2-5); } else if (k==="Down"){ v.y=Math.min(235,v.y+5); v.y2=Math.min(215,v.y2+5); } else return;
      c.lblXRay.loc(v.x,v.y); c.picXRay.loc(v.x2,v.y2); },
    "btnPizza.click":function(){ v.mv=false; c.picXRay.loc(167,111); c.lblXRay.loc(172,131); F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.t.TimerScore.enabled=false; c.picNextLevel.visible=true; c.picXRay.visible=true; c.lblXRay.visible=true;
      c.lblQuick.text="Stoked! That's exactly what John had for lunch!!"; c.lblTime.foreColor="#808080"; F.hide(btns.filter(function(b){return b!=="btnPizza";})); c.btnPizza.enabled=false; } };
  btns.forEach(function(b){ if (b!=="btnPizza") on[b+".click"]=strike; });
  return {keys:"arrows", on:on, tick:tick};
};
/* ============ Level 16: survive the monsters, reach the safe zone ============ */
L.frmLevel0016 = function(F){ var G=G_(); var c=F.c; var v=F.vars; v.mv=true; v.kill=true; v.X=180; v.Y=180; v.e=[[50,100],[330,110],[180,360]]; v.survive=9; v.rx=0; v.ry=0;
  var tick=std(F,16,{timeoutText:"Ouch. Ran out of time.", timeout:function(){ v.kill=false; c.lblQuick.backColor="#FF0000"; },
    gameOver:function(){ ["TimerEnemyMove","TimerBegin","TimerTimeLeft"].forEach(function(t){F.t[t].enabled=false;}); c.lblNumber.visible=false; c.lblQuick.backColor="#FF0000"; }});
  function touch(a,b){ a=c[a]; b=c[b]; return a.x<b.x+b.width && b.x<a.x+a.width && b.visible && a.y<b.y+b.height && b.y<a.y+a.height; }
  function strike(){ F.red(); c.lblQuick.text="You let the monster touch you!!"; c.lblQuick.backColor="#FF0000"; ["TimerBegin","TimerScore","TimerTimeLeft","TimerShowTime"].forEach(function(t){F.t[t].enabled=false;}); c.lblNumber.visible=false; F.strike(); }
  tick.TimerEnemyMove=function(){ if (!v.mv) return;
    for (var i=0;i<3;i++){ var e=v.e[i], pic=c["picEnemy"+(i+1)];
      if (v.X===e[0] && v.Y!==e[1]){ e[1]+= v.Y>e[1]?5:-5; }
      else if (v.Y===e[1] && v.X!==e[0]){ e[0]+= v.X>e[0]?5:-5; }
      else if (v.X!==e[0] && v.Y!==e[1]){ if (Math.random()<0.5){ e[0]+= v.X>e[0]?5:-5; } else { e[1]+= v.Y>e[1]?5:-5; } }
      pic.loc(e[0],e[1]); }
    if (v.kill && (touch("picEnemy1","picJohn")||touch("picEnemy2","picJohn")||touch("picEnemy3","picJohn"))){ v.kill=false; strike(); } };
  tick.TimerBegin=function(){ v.survive-=1; c.lblNumber.text=String(v.survive);
    if (v.survive===0){ c.lblQuick.text="Sweet! Now get so the safe zone! Quick!"; c.lblNumber.visible=false; c.lblTime.visible=true; F.t.TimerTimeLeft.enabled=true; F.t.TimerShowTime.enabled=true; F.t.TimerScore.enabled=true;
      do { v.rx=Math.floor(348*Math.random()); v.ry=Math.floor(200*Math.random()+50); } while ((v.rx>=v.X-5 && v.rx<=v.X+47) && (v.ry>=v.Y-5 && v.ry<=v.Y+74));
      c.lblSafeZone.loc(v.rx,v.ry); c.picNextLevel.loc(v.rx+3,v.ry+13); c.lblSafeZone.visible=true; } };
  return { keys:"arrows", on:{ "form.load":load(F), "picNextLevel.click":nextLevel(F,16),
    "form.keydown":function(k){
      if (k==="Right") v.X=Math.min(380,v.X+10); else if (k==="Left") v.X=Math.max(0,v.X-10); else if (k==="Up") v.Y=Math.max(30,v.Y-10); else if (k==="Down") v.Y=Math.min(370,v.Y+10);
      if (/^(Right|Left|Up|Down)$/.test(k)) c.picJohn.loc(v.X,v.Y);
      if (v.X>=v.rx && v.X<=v.rx+34 && v.Y>=v.ry && v.Y<=v.ry+31 && c.lblSafeZone.visible){ v.mv=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.t.TimerScore.enabled=false; c.picNextLevel.visible=true;
        c.picFake1.loc(v.e[0][0],v.e[0][1]); c.picFake2.loc(v.e[1][0],v.e[1][0]); c.picFake3.loc(v.e[2][0],v.e[2][1]); // (original passes Location2X twice for picFake2)
        F.hide(["picEnemy1","picEnemy2","picEnemy3"]); F.show(["picFake1","picFake2","picFake3"]); c.lblQuick.text="Super!"; c.lblTime.foreColor="#808080"; } }
  }, tick:tick };
};
/* ============ Level 17: click the red words in order ============ */
L.frmLevel0017 = function(F){ var G=G_(); var c=F.c; var v=F.vars; v.begin=5; v.ok=1; v.ooo=true;
  var tick=std(F,17,{timeoutText:"Ouch. Ran out of time.", timeout:function(){ c.lblQuick.backColor="#FF0000"; },
    gameOver:function(){ ["TimerTimeLeft","TimerShowTime","TimerBegin"].forEach(function(t){F.t[t].enabled=false;}); c.gbxWords.visible=false; c.lblQuick.backColor="#FF0000"; }});
  tick.TimerTimeLeft=function(){ if (G.lives>0 && F.t.TimerTimeLeft.enabled){ v.count-=1; if (v.count===0){ F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; c.lblQuick.text="Ouch. Ran out of time."; c.lblQuick.backColor="#FF0000"; c.lblTime.text="Time Remaining: 0 sec"; F.red(); F.strike(); } } };
  tick.TimerBegin=function(){ v.begin-=1; if (v.begin===0){ c.gbxWords.visible=false; c.lblQuick.text="Now! Click the red words in the order they appeared!"; F.t.TimerScore.enabled=true; F.t.TimerShowTime.enabled=true; F.t.TimerTimeLeft.enabled=true; F.t.TimerBegin.enabled=false; F.t.TimerGameOver.enabled=true; } };
  function strike(){ F.red(); if (v.ooo) c.lblQuick.text="That's not the right order..."; c.lblQuick.backColor="#FF0000"; F.t.TimerScore.enabled=false; F.t.TimerTimeLeft.enabled=false; F.t.TimerShowTime.enabled=false; F.strike(); }
  function step(n){ return function(){ if (v.ok===n) v.ok+=1; else strike(); }; }
  function notRed(msg){ return function(){ v.ooo=false; c.lblQuick.text=msg; strike(); }; }
  return { on:{ "form.load":load(F), "picNextLevel.click":nextLevel(F,17),
    "picAntEater.click":step(1), "picCat.click":step(2), "picElephant.click":step(3),
    "picZebra.click":function(){ if (v.ok===4){ ["TimerTimeLeft","TimerShowTime","TimerScore","TimerBegin"].forEach(function(t){F.t[t].enabled=false;}); c.picNextLevel.visible=true; F.setEnabled(["picAntEater","picCat","picDog","picElephant","picPizza","picSweatShirt","picTV","picZebra"],false); c.lblQuick.text="Whoo! Excelent"; c.lblTime.foreColor="#808080"; } else strike(); },
    "PictureBox1.click":notRed("That word wasn't in red!"), "picTV.click":notRed("Do you like TV?"), "picDog.click":notRed("That word wasn't even on the list!"),
    "picSweatShirt.click":notRed("Red Sweatshirt no = red word."), "picPizza.click":notRed("Fatty...")
  }, tick:tick };
};
/* ============ Level 18: catch the teleporting Abra ============ */
L.frmLevel0018 = function(F){ var G=G_(); var c=F.c; var v=F.vars; v.quick=true; v.rx=0; v.ry=0;
  var tick=std(F,18,{timeout:function(){ F.t.TimerTeleport.enabled=false; c.lblBlankBlack.visible=false; c.picAbra2.visible=false; }, gameOver:function(){ c.lblBlankBlack.visible=false; c.picAbra2.visible=false; }});
  function tp(){ v.rx=Math.floor(420*Math.random()+2); v.ry=Math.floor(242*Math.random()+49); c.picAbra2.loc(v.rx,v.ry); }
  function startFrenzy(){ v.quick=false; tp(); F.t.TimerTeleport.enabled=true; c.lblBlankBlack.visible=false; c.lblQuick.text="AH! It's teleporting like crazy! You gotta go quick!!"; }
  function catchAbra(){ c.lblQuick.text="Congrats! You caught Abra!!"; c.lblTime.foreColor="#808080"; c.picPokeBall.visible=true; c.picOpenPokeBallSpace.visible=false; c.picNextLevel.visible=true; c.picAbra2.visible=false; c.lblBlankBlack.visible=false;
    ["TimerTeleport","TimerTimeLeft","TimerShowTime","TimerScore"].forEach(function(t){F.t[t].enabled=false;}); if (!v.quick) c.picPokeBall.loc(v.rx+18,v.ry+14); else c.picPokeBall.loc(32,253); }
  tick.TimerTeleport=tp;
  return { rightClick:true, on:{ "form.load":function(){ load(F)();
      if (!F.def.controls.CatchAbraMenu){ F.def.controls.CatchAbraMenu={items:["CatchAbraItem"], type:"ContextMenuStrip"}; F.def.controls.CatchAbraItem={text:"Catch Abra", type:"ToolStripMenuItem"}; }
      c.picAbra2.def.contextMenu="CatchAbraMenu"; },
    "picNextLevel.click":nextLevel(F,18),
    "lblBlankBlack.mouseenter":startFrenzy,
    "picAbra2.click":function(){
      // A finger landing on Abra never crosses the black margin, so the first tap has to start the frenzy instead of catching him.
      if (G.touchUI() && c.lblBlankBlack.visible){ startFrenzy(); return; }
      catchAbra(); },
    "CatchAbraItem.click":function(){ catchAbra(); }
  }, tick:tick };
};
/* ============ Level 19: cover the reds ============ */
L.frmLevel0019 = function(F){ var G=G_(); var c=F.c; var v=F.vars; v.mv=true; v.X=200; v.Y=200; v.gone=0;
  var tick=std(F,19,{timeout:function(){ v.mv=false; }});
  tick.TimerSUCCESS=function(){ if (!F.t.TimerTimeLeft.enabled) return; var g=v.gone;
    if (g===1) c.lblQuick.text="Nice! Got 1!"; else if (g===2) c.lblQuick.text="Sweet! Got 2!"; else if (g===3) c.lblQuick.text="WHOO! 1 left!";
    else if (g===4){ c.lblTime.foreColor="#808080"; c.lblQuick.text="Well Shucks! You got them all! Just one level left..."; ["TimerShowTime","TimerTimeLeft","TimerScore","TimerSUCCESS"].forEach(function(t){F.t[t].enabled=false;}); } };
  var reds=[[25,50,"picRed1","picNextLevel"],[325,100,"picRed2","picNextLevel2"],[325,250,"picRed3","picNextLevel3"],[75,300,"picRed4","picNextLevel4"]];
  var nx=nextLevel(F,19);
  return { keys:"arrows", on:{ "form.load":load(F), "picNextLevel.click":nx, "picNextLevel2.click":nx, "picNextLevel3.click":nx, "picNextLevel4.click":nx,
    "form.keydown":function(k){ if (!v.mv) return;
      for (var i=0;i<4;i++){ var r=reds[i]; if (v.X===r[0] && v.Y===r[1] && c[r[2]].visible){ c[r[2]].visible=false; v.gone+=1; if (v.gone!==4) c[r[3]].visible=false; break; } }
      if (k==="Right") v.X=Math.min(425,v.X+25); else if (k==="Left") v.X=Math.max(0,v.X-25); else if (k==="Down") v.Y=Math.min(375,v.Y+25); else if (k==="Up") v.Y=Math.max(50,v.Y-25); else return;
      c.picBlue.loc(v.X,v.Y); }
  }, tick:tick };
};
/* ============ Level 20: "Click for Game Over!" and the title-screen hunt ============ */
L.frmLevel0020 = function(F){ var G=G_(); var c=F.c; var v=F.vars; v.count=30; v.chg=0; v.order=1;
  var tick=std(F,20,{count:30});
  tick.TimerGameOver=function(){ if (G.lives===0){ F.t.TimerGameOver.enabled=false; F.gameOver(20,"lblQuick"); } };
  tick.TimerChangeButton=function(){ if (c.btnClick.text==="Click for Game Over!"){ v.chg+=1; if (v.chg===5){ c.btnClick.text="Click to begin level 20!"; F.t.TimerChangeButton.enabled=false; } } };
  var pics=["picArrow","picCTopMolars","picClimbUp","picDMissingNose","picDotTheI","picFlipping","picHang1","picHang2","picIAmBridge","picLargeEyebrow","picLeftEyeRightSide","picOnTopHumanBridge","picRightEyeLeftSide","picSafe","picSunMiddleRay","picWalkingAcrossBridge"];
  function strike(){ F.red(); c.lblQuick.text="That's not what you were supposed to do!"; F.t.TimerTimeLeft.enabled=false; F.t.TimerScore.enabled=false; F.strike(); }
  var steps=[["picHang1","Good! Now click where the d's nose should be."],["picDMissingNose","Sweeeet! Now, who's the safest?"],["picSafe","Yeah, who's climbing straight up a ladder?"],["picClimbUp","Bodacious! Now click the sun's left eye."],
    ["picLeftEyeRightSide","\u00A1Asombroso! How 'bout the C's top molars?"],["picCTopMolars","You gots it. Who's the highest of them all?"],["picHang2","Noice! This one's tricky: Click the only arrow!"],["picArrow","Well done! Now click the sun's right eye."],
    ["picRightEyeLeftSide","You know left from right! Who's on on a human bridge?"],["picOnTopHumanBridge","Good.. Now click the large eyebrow. (It's not a hat)"],["picLargeEyebrow","Mmhmm. Now click the dot of the i. Just for kicks."],["picDotTheI","Good! Click the human bridge itself now."],
    ["picIAmBridge","Yup. Who's walking across a real bridge?"],["picWalkingAcrossBridge","Gallant! Who's almost upsidedown?"],["picFlipping","Fresh. Click the middle sun ray!"]];
  var on={ "form.load":load(F), "picNextLevel.click":nextLevel(F,20),
    "btnClick.mouseenter":function(){ F.t.TimerChangeButton.enabled=true; },
    "form.mouseenter":function(){ F.t.TimerChangeButton.enabled=false; v.chg=0; },
    "btnClick.click":function(){
      if (c.btnClick.text==="Click for Game Over!"){ G.lives=0; v.keepGameOverText=true; c.lblQuick.text="NOOOO! :(  You just lost all your lives!! 'Game Over' means 'Game Over'!!"; c.lblLives.text="Lives Remaining: 0"; F.t.TimerChangeButton.enabled=false; }
      else if (c.btnClick.text==="Click to begin level 20!"){ c.lblTime.visible=true; F.t.TimerTimeLeft.enabled=true; F.t.TimerScore.enabled=true; c.btnClick.visible=false; c.picTitleScreen.visible=true; F.show(pics); c.lblQuick.textAlign="TopCenter"; c.lblQuick.text="Quick! Click the guy who's hanging on by a hand!"; } },
    "ChangeToToolStripMenuItem.click":function(){ c.btnClick.text="Click to begin level 20!"; },
    "picSunMiddleRay.click":function(){ if (v.order===16){ v.order+=1; c.btnFinished.visible=true; c.picNextLevel.visible=true; c.lblFinished.visible=true; F.t.TimerTimeLeft.enabled=false; c.lblTime.foreColor="#808080"; F.t.TimerScore.enabled=false; F.setEnabled(pics,false); c.picDMissingNose.visible=false; } },
    "btnFinished.click":function(){ c.btnFinished.text="Bad! It says 'Don't.'"; strike(); } };
  steps.forEach(function(s,i){ on[s[0]+".click"]=function(){ if (v.order===i+1){ v.order+=1; c.lblQuick.text=s[1]; } else strike(); }; });
  return {rightClick:true, on:on, tick:tick, touchPad:{names:pics, pad:20, active:function(){
    if (v.order>=1 && v.order<=15) return steps[v.order-1][0];
    if (v.order===16) return "picSunMiddleRay";
    return null;
  }}};
};
})();
