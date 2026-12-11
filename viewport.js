/* Mobile viewport bridge. Layout is based on the whole available browser
 * viewport, never on the leftover canvas height after the controls are laid out.
 * Keep the layout stable when iOS toolbars/keyboard or pinch zoom change the
 * visual viewport. The rendering/physics coordinate systems remain separate.
 */
(() => {
  'use strict';
  const number=(v,fallback)=>Number.isFinite(v)&&v>0?v:fallback;
  function classify(width,height,previous=null) {
    const w=Math.max(1,width),h=Math.max(1,height);
    // A keyboard or a moving browser toolbar must not turn a portrait phone
    // into a landscape game simply because the remaining height is short.
    const sameWidth=previous&&Math.abs(previous.width-w)<8;
    const shortLandscape=w>=500&&w<=1180&&h<=540&&w/h>=1.30;
    if(sameWidth&&previous.profile==='portrait'&&w<=900)return 'portrait';
    if(shortLandscape)return 'landscape';
    if(w<=600||(w<=900&&h>=w*.98))return 'portrait';
    return 'desktop';
  }
  function measure(win,doc,previous=null) {
    const root=doc.documentElement;
    const width=Math.round(number(win.innerWidth,number(root?.clientWidth,1)));
    const layoutHeight=Math.round(number(win.innerHeight,number(root?.clientHeight,1)));
    const vv=win.visualViewport;
    const unzoomed=!vv||Math.abs(number(vv.scale,1)-1)<.025;
    // Do not fight accessibility zoom: a zoomed page pans normally; all
    // fixed-height surfaces retain the last unzoomed layout dimensions.
    if(!unzoomed&&previous)return previous;
    const height=Math.round(unzoomed?number(vv?.height,layoutHeight):layoutHeight);
    const top=vv&&unzoomed?Math.max(0,Math.round(vv.offsetTop||0)):0;
    const profile=classify(width,layoutHeight,previous);
    return {width,height,top,layoutHeight,profile};
  }
  function apply(doc,view) {
    const root=doc.documentElement;
    if(root?.dataset)root.dataset.layout=view.profile;
    root?.style?.setProperty('--app-viewport-height',view.height+'px');
    root?.style?.setProperty('--app-viewport-top',view.top+'px');
  }
  window.NorthPoleViewport=Object.freeze({classify,measure,apply});
  if(typeof document!=='undefined'&&document.documentElement)apply(document,measure(window,document));
})();
