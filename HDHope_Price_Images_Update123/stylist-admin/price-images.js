(function () {
  'use strict';
  window.mountStylistPriceImages = async function (client, stylistId, anchor) {
    var panel=document.createElement('section');panel.style.marginTop='30px';
    var title=document.createElement('h2');title.textContent='我的價目表圖片';
    var host=document.createElement('div');
    var save=document.createElement('button');save.type='button';save.textContent='儲存價目表圖片';
    var message=document.createElement('p');message.setAttribute('role','status');
    panel.append(title,host,save,message);anchor.after(panel);
    try {
      var result=await client.from('stylists').select('price_images').eq('id',stylistId).single();
      if(result.error)throw result.error;
      var expected=result.data.price_images || [];
      var editor=window.HDPriceImages.mount(host,{
        value:expected,defaultAlt:'設計師個人服務價目表',
        url:function(path){return client.storage.from('media').getPublicUrl(path).data.publicUrl;},
        onBusyChange:function(busy){save.disabled=busy;},
        upload:async function(file){
          var blob=await window.HDPriceImages.prepare(file);
          var path='price-lists/'+stylistId+'/'+crypto.randomUUID()+'.webp';
          var uploaded=await client.storage.from('media').upload(path,blob,{contentType:'image/webp',upsert:false});
          if(uploaded.error)throw uploaded.error;
          return {path:path};
        }
      });
      save.addEventListener('click',async function(){
        if(editor.isBusy())return;
        save.disabled=true;message.textContent='正在儲存...';
        // Disable the entire editor while persisting its snapshot.
        var controls=Array.from(host.querySelectorAll('button,input'));
        var prior=controls.map(function(c){return c.disabled;});controls.forEach(function(c){c.disabled=true;});
        try{
          var response=await client.rpc('update_my_price_images',{p_images:editor.getValue(),p_expected_images:expected});
          if(response.error)throw response.error;
          expected=response.data;
          message.textContent='✅ 價目表已儲存；官網重建後更新。自動排程約每 15 分鐘檢查一次，也可請管理員手動發布。';
          message.className='success';
        }catch(e){message.textContent='❌ 儲存失敗：'+e.message;message.className='error';}
        finally{controls.forEach(function(c,i){c.disabled=prior[i];});save.disabled=false;}
      });
    }catch(e){
      save.disabled=true;message.textContent='價目表功能尚未啟用或讀取失敗，請管理員確認已執行價目表資料庫更新。'+e.message;message.className='error';
    }
  };
}());
