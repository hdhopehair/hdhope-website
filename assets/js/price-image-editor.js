/* Shared price-list editor. Supabase permissions remain enforced on the server. */
(function () {
  'use strict';
  var TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  function validateFile(file) {
    if (!file || TYPES.indexOf(file.type) < 0) throw Error('請選擇 JPG、PNG 或 WebP 圖片');
    if (!file.size || file.size > 12 * 1024 * 1024) throw Error('每張圖片需小於 12MB');
  }
  async function prepare(file) {
    validateFile(file);
    var objectUrl = URL.createObjectURL(file);
    try {
      var image = await new Promise(function (resolve, reject) {
        var img = new Image();
        img.onload = function () { resolve(img); };
        img.onerror = function () { reject(Error('無法讀取圖片，請重新匯出 JPG 或 PNG')); };
        img.src = objectUrl;
      });
      if (!image.naturalWidth || !image.naturalHeight) throw Error('圖片尺寸無效');
      var scale = Math.min(1, 3200 / Math.max(image.naturalWidth, image.naturalHeight));
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      var ctx = canvas.getContext('2d');
      if (!ctx) throw Error('此瀏覽器無法處理圖片');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/webp', .92); });
      if (!blob || blob.type !== 'image/webp') throw Error('請改用支援 WebP 的 Chrome 或 Safari');
      if (blob.size > 8 * 1024 * 1024) throw Error('轉檔後仍超過 8MB，請先縮小圖片');
      return blob;
    } finally { URL.revokeObjectURL(objectUrl); }
  }
  function mount(host, options) {
    var value = (Array.isArray(options.value) ? options.value : []).map(function (x) { return {path:x.path, alt:x.alt || ''}; });
    var busy = false, locked = false;
    host.classList.add('price-editor');
    function element(tag, text) { var e = document.createElement(tag); if (text) e.textContent = text; return e; }
    function changed() { if (options.onChange) options.onChange(value.map(function (x) { return Object.assign({},x); })); }
    function button(label, action) {
      var b = element('button', label); b.type = 'button'; b.className = 'btn btn--ghost btn--sm';
      b.disabled = busy || locked; b.addEventListener('click', action); return b;
    }
    var message = element('p'); message.setAttribute('role','status');
    async function choose(index) {
      var input = element('input'); input.type='file'; input.accept=TYPES.join(','); input.multiple=index==null;
      input.addEventListener('change', async function () {
        var files=Array.from(input.files || []);
        if (!files.length || busy || locked) return;
        if (index==null && value.length + files.length > 6) { message.textContent='最多可放 6 張價目表'; return; }
        try { files.forEach(validateFile); } catch(e) { message.textContent=e.message; return; }
        busy=true; if(options.onBusyChange) options.onBusyChange(true); draw();
        try {
          for (var file of files) {
            message.textContent='正在處理：'+file.name;
            var result = await options.upload(file);
            if (!result || typeof result.path !== 'string' || !result.path) throw Error('圖片上傳未成功，請重試');
            var item={path:result.path, alt:index==null ? (options.defaultAlt || '服務價目表') : value[index].alt};
            if(index==null) value.push(item); else value[index]=item;
            changed();
          }
          message.textContent='圖片已上傳，請按下儲存，官網才會套用。';
        } catch(e) { message.textContent='上傳失敗：'+e.message; }
        finally { busy=false; if(options.onBusyChange) options.onBusyChange(false); draw(); }
      });
      input.click();
    }
    function draw() {
      host.replaceChildren();
      var hint=element('p','可上傳 1～6 張 JPG／PNG／WebP，保留原比例。新增圖片後將優先顯示圖片價目；全部移除並儲存後恢復原文字價目。');
      host.appendChild(hint);
      value.forEach(function(item,index){
        var card=element('div'); card.className='price-editor__item';
        var img=element('img'); img.src=options.url(item.path); img.alt=item.alt; img.loading='lazy';
        var label=element('label','圖片說明（可留白）');
        var alt=element('input');alt.type='text';alt.value=item.alt;alt.maxLength=300;alt.disabled=busy||locked;
        alt.setAttribute('aria-label','第 '+(index+1)+' 張價目表的圖片說明');
        alt.addEventListener('input',function(){value[index].alt=alt.value;changed();});label.appendChild(alt);
        var controls=element('div');controls.className='btn-row';
        controls.append(button('更換',function(){choose(index);}),button('移除',function(){value.splice(index,1);changed();draw();}));
        var up=button('上移',function(){[value[index-1],value[index]]=[value[index],value[index-1]];changed();draw();});up.disabled=busy||locked||index===0;
        var down=button('下移',function(){[value[index+1],value[index]]=[value[index],value[index+1]];changed();draw();});down.disabled=busy||locked||index===value.length-1;
        controls.append(up,down);card.append(img,label,controls);host.appendChild(card);
      });
      var add=button('＋ 上傳價目表圖片',function(){choose(null);});add.disabled=busy||locked||value.length>=6;
      host.append(add,message);
    }
    draw();
    return { getValue:function(){return value.map(function(x){return Object.assign({},x);});},isBusy:function(){return busy;},setDisabled:function(on){locked=!!on;draw();} };
  }
  window.HDPriceImages={mount:mount,prepare:prepare};
}());
