/* explicit presentation semantics. Does not change document data or confirmation handlers. */
(()=>{
 const danger=['deleteDraft','deleteCustomTemplate','assetRemove','vcDel','vcPresetDel','vcProjectDel','qaSkip','qaSkipProceed'];
 const caution=['floatReset','floatResetColor','inlineReset','clearMarks','styleBlockReset','styleReset','removeRule','qaReset','restoreVersion','vcRemove','vcResetCrop','vcResetTone','inline-color-reset','inline-background-reset'];
 // CSS handles dynamic controls and the live import destination; no stale semantic class.
 for(const id of danger)document.getElementById(id)?.classList.add('wes-destructive');
 for(const id of caution)document.getElementById(id)?.classList.add('wes-caution');
 document.querySelector('.version')?.setAttribute('aria-label',document.title);
})();
