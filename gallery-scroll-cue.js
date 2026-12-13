/* Scroll hints do not intercept the rail. Rebase after restoring a saved offset. */
const WESGalleryScrollCue = (() => {
  function bind(rail, cue, {dismissed=false,onChange=()=>{}} = {}) {
    let position=rail.scrollLeft;
    function update() {
      cue.classList.toggle('wes-cue-dismissed',dismissed);
      if(dismissed)cue.setAttribute('aria-hidden','true');
      else cue.removeAttribute('aria-hidden');
      onChange(dismissed);
    }
    rail.addEventListener('scroll',()=>{
      if(!dismissed && Math.abs(rail.scrollLeft-position)>=24){
        dismissed=true;
        update();
      }
    },{passive:true});
    update();
    return {
      rebase(){position=rail.scrollLeft;},
      replay(){position=rail.scrollLeft;dismissed=false;update();},
    };
  }
  return Object.freeze({bind});
})();
