(function () {
  'use strict';
  var dialog=null, image=null, original=null, trigger=null;
  document.addEventListener('click',function(e){
    var link=e.target.closest('a[data-price-image]');
    if(!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button) return;
    if(typeof HTMLDialogElement==='undefined' || !HTMLDialogElement.prototype.showModal) return;
    if(!dialog){
      dialog=document.createElement('dialog');dialog.className='price-images__dialog';dialog.setAttribute('aria-label','放大價目表');
      var actions=document.createElement('div');actions.className='price-images__actions';
      original=document.createElement('a');original.textContent='開啟原圖／進一步放大';original.target='_blank';original.rel='noopener';
      var close=document.createElement('button');close.type='button';close.textContent='關閉';close.addEventListener('click',function(){dialog.close();});
      image=document.createElement('img');actions.append(original,close);dialog.append(actions,image);document.body.appendChild(dialog);
      dialog.addEventListener('close',function(){if(trigger)trigger.focus();});
      dialog.addEventListener('click',function(ev){if(ev.target===dialog){var b=dialog.getBoundingClientRect();if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)dialog.close();}});
    }
    e.preventDefault();trigger=link;image.src=link.href;image.alt=link.querySelector('img').alt;original.href=link.href;
    if(!dialog.open)dialog.showModal();
  });
}());
