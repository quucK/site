/* Live request/reply support. No administrator presence indicator. */
'use strict';
// Wayfar support chime v1
const wfSupportChime = (() => {
  let audio = null, guestLast = null, counts = null;
  function unlock() {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      if (!audio || audio.state === 'closed') audio = new Context();
      if (audio.state !== 'running') audio.resume().catch(() => {});
    } catch (_) { /* Chat must keep working when audio is unavailable. */ }
  }
  for (const event of ['pointerdown', 'pointerup', 'keydown', 'click']) {
    document.addEventListener(event, unlock, {capture:true, passive:true});
  }
  function play() {
    try {
      if (!audio || audio.state !== 'running') return;
      const start = audio.currentTime + 0.012;
      const osc = audio.createOscillator();
      const volume = audio.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, start);
      osc.frequency.exponentialRampToValueAtTime(790, start + 0.09);
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.15, start + 0.009);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.38);
      osc.connect(volume);
      volume.connect(audio.destination);
      osc.onended = () => { osc.disconnect(); volume.disconnect(); };
      osc.start(start);
      osc.stop(start + 0.4);
    } catch (_) { /* Audio errors must never block incoming messages. */ }
  }
  return {
    guest(data) {
      const last = data.messages.reduce((n, m) =>
        m.sender === 'admin' ? Math.max(n, m.id) : n, 0);
      if (guestLast !== null && last > guestLast && data.unread > 0) play();
      guestLast = Math.max(guestLast || 0, last);
    },
    admin(data) {
      const next = new Map(data.threads.map(t => [t.id, t.unread]));
      if (counts && data.threads.some(t => t.unread > (counts.get(t.id) || 0))) play();
      counts = next;
    },
    opened(id, unread) {
      if (counts && unread > (counts.get(id) || 0)) {
        counts.set(id, unread);
        play();
      }
    },
    read(id) { if (counts) counts.set(id, 0); }
  };
})();
const supportIsAdmin=!!$('admin');
let supportOpen=false,guestBusy=false,guestSendBusy=false,guestFingerprint='',guestRead=0;
let supportAdminSelected=null,supportAdminListFingerprint='',supportAdminMessagesFingerprint='',supportAdminRead=new Map(),supportAdminSequence=0,supportAdminBusy=false,supportAdminSendBusy=false,supportKnownUnread=null;
const supportDrafts=new Map();
let guestLoadError=false,adminLoadError=false;
const supportDate=new Intl.DateTimeFormat(interfaceLanguage,{hour:'2-digit',minute:'2-digit'});
const supportTime=s=>supportDate.format(new Date(s*1000));
function supportBadge(element,count){
 if(!element)return;element.textContent=count>99?'99+':String(count||'');
 if(element.id==='adminSupportUnread')element.classList.toggle('hide',!count);
 else element.hidden=!count;
}
function supportMessageMarkup(messages,side){
 if(!messages.length)return '<div class="support-empty">'+esc(t(side==='customer'?'Напишите сообщение — ответ появится здесь.':'Пока нет сообщений.'))+'</div>';
 return messages.map(m=>'<div class="support-bubble '+(m.sender===side?'self':'other')+'"><div'+(m.code==='text'?' data-no-translate':'')+'>'+esc(m.code==='text'?m.text:t(m.text))+'</div><small>'+esc(m.sender==='admin'?t('Поддержка'):t('Посетитель'))+' · '+esc(supportTime(m.created))+'</small></div>').join('');
}
function enableSend(input,button,busy=false){if(input&&button)button.disabled=busy||input.disabled||!input.value.trim()}
function enterToSend(input,form,button){
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!button.disabled)form.requestSubmit()}});
}
function supportSetGuestOpen(open){
 supportOpen=open;
 $('supportWindow').hidden=!open;
 $('supportToggle').setAttribute('aria-expanded',String(open));
 if(open){guestFingerprint='';refreshGuestSupport();if(!$('supportQuestion').disabled)$('supportQuestion').focus();else $('supportClose').focus()} else {$('supportToggle').focus()}
}
async function refreshGuestSupport(){
 if(supportIsAdmin||guestBusy)return;
 guestBusy=true;
 try{
  const data=await api('support');
  wfSupportChime.guest(data);
  supportBadge($('supportUnread'),data.unread);
  if(!supportOpen)return;
  $('supportQuestion').disabled=false;
  enableSend($('supportQuestion'),$('supportSend'),guestSendBusy);
  const sig=JSON.stringify(data.messages);
  if(sig!==guestFingerprint){guestFingerprint=sig;const history=$('supportHistory');history.innerHTML=supportMessageMarkup(data.messages,'customer');history.scrollTop=history.scrollHeight}
  const last=data.messages.at(-1)?.id||0;
  if(data.unread&&last&&last!==guestRead&&supportOpen){
   await api('support/read',{last});guestRead=last;supportBadge($('supportUnread'),0)
  }
  if(guestLoadError){guestLoadError=false;$('supportFeedback').textContent=''}
 }catch(e){if(supportOpen){guestLoadError=true;$('supportFeedback').textContent=t('Не удалось загрузить сообщения. Повторите через несколько секунд.')}}
 finally{guestBusy=false}
}
function renderSupportAdmin(){
 if(!supportIsAdmin||!$('adminPanel'))return;
 $('adminPanel').innerHTML='<h2>'+esc(t('Live-поддержка'))+'</h2><p class="support-admin-intro">'+esc(t('Текстовый чат: напишите ответ в поле ниже.'))+'</p><section class="support-admin"><aside class="support-admin-threads" id="supportAdminThreads" aria-label="'+esc(t('Обращения'))+'"></aside><div class="support-admin-conversation"><div class="support-admin-title" id="supportAdminTitle">'+esc(t('Выберите диалог'))+'</div><div class="support-history" id="supportAdminHistory" role="log" aria-live="polite"></div><form id="supportAdminForm" class="support-compose"><label for="supportAdminReply">'+esc(t('Сообщение'))+'</label><div class="support-compose-row"><textarea id="supportAdminReply" rows="2" maxlength="500" required disabled placeholder="'+esc(t('Напишите сообщение…'))+'"></textarea><button class="primary" id="supportAdminSend" type="submit" disabled>'+esc(t('Отправить'))+'</button></div><p class="support-hint">'+esc(t('Вопросы о поездках. Не отправляйте реквизиты и ссылки.'))+'</p><p class="support-feedback" id="supportAdminFeedback" role="status"></p></form></div></section>';
 supportAdminListFingerprint='';supportAdminMessagesFingerprint='';
 $('supportAdminThreads').onclick=e=>{const btn=e.target.closest('[data-support-thread]');if(!btn)return;if(supportAdminSelected)supportDrafts.set(supportAdminSelected,$('supportAdminReply').value);supportAdminSelected=btn.dataset.supportThread;$('supportAdminReply').value=supportDrafts.get(supportAdminSelected)||'';$('supportAdminReply').disabled=true;enableSend($('supportAdminReply'),$('supportAdminSend'),true);$('supportAdminFeedback').textContent='';supportAdminMessagesFingerprint='';supportAdminListFingerprint='';refreshAdminSupport(true)};
 $('supportAdminReply').value=supportDrafts.get(supportAdminSelected)||'';
 $('supportAdminReply').oninput=()=>{if(supportAdminSelected)supportDrafts.set(supportAdminSelected,$('supportAdminReply').value);enableSend($('supportAdminReply'),$('supportAdminSend'),supportAdminSendBusy);$('supportAdminFeedback').textContent=''};
 enterToSend($('supportAdminReply'),$('supportAdminForm'),$('supportAdminSend'));
 $('supportAdminForm').onsubmit=async e=>{
   e.preventDefault();
   const thread=supportAdminSelected,select=$('supportAdminReply'),text=select.value.trim();
   if(!thread||!text||supportAdminSendBusy||select.disabled)return;
   const button=$('supportAdminSend');supportAdminSendBusy=true;button.disabled=true;
   try{await api('admin/support/message',{thread,text});if((supportDrafts.get(thread)||'').trim()===text)supportDrafts.delete(thread);if(supportAdminSelected===thread&&select.isConnected&&select.value.trim()===text)select.value='';if($('supportAdminFeedback'))$('supportAdminFeedback').textContent='';await refreshAdminSupport(true)}
   catch(err){if($('supportAdminFeedback'))$('supportAdminFeedback').textContent=err.message}
   finally{supportAdminSendBusy=false;if(button.isConnected)enableSend(select,button,false)}
 };
 refreshAdminSupport(true)
}
async function refreshAdminSupport(force=false){
 if(!supportIsAdmin||view!=='admin'||(supportAdminBusy&&!force))return;
 supportAdminBusy=true;const seq=++supportAdminSequence;
 try{
  const data=await api('admin/support');
  if(seq!==supportAdminSequence||view!=='admin')return;
  wfSupportChime.admin(data);
  supportBadge($('adminSupportUnread'),data.unread);
  if(supportKnownUnread!==null&&data.unread>supportKnownUnread&&adminPage!=='support')notify('Новое обращение в Live-поддержку');
  supportKnownUnread=data.unread;
  if(adminPage!=='support'||!$('supportAdminThreads'))return;
  const threads=data.threads;
  if(!threads.some(x=>x.id===supportAdminSelected)){supportAdminSelected=threads.find(x=>x.unread)?.id||threads[0]?.id||null;$('supportAdminReply').value=supportDrafts.get(supportAdminSelected)||''}
  const listSig=JSON.stringify([threads,supportAdminSelected]);
  if(listSig!==supportAdminListFingerprint){
   supportAdminListFingerprint=listSig;
   $('supportAdminThreads').innerHTML=threads.length?threads.map(x=>'<button class="support-thread '+(x.id===supportAdminSelected?'active':'')+'" type="button" data-support-thread="'+esc(x.id)+'"><span class="support-thread-top"><strong>'+esc(t('Обращение'))+' #'+esc(x.id.slice(-6))+'</strong>'+(x.unread?'<span class="support-badge">'+esc(x.unread>99?'99+':x.unread)+'</span>':'')+'</span><span class="support-thread-preview"'+(x.last_code==='text'?' data-no-translate':'')+'>'+esc(x.last_code==='text'?x.last_text:t(x.last_text))+'</span><small>'+esc(supportTime(x.updated))+'</small></button>').join(''):'<div class="support-empty">'+esc(t('Нет обращений.'))+'</div>';
  }
  if(!supportAdminSelected){$('supportAdminTitle').textContent=t('Выберите диалог');$('supportAdminHistory').innerHTML='<div class="support-empty">'+esc(t('Пока нет сообщений.'))+'</div>';$('supportAdminReply').disabled=true;$('supportAdminSend').disabled=true;return}
  const selected=supportAdminSelected;
  const result=await api('admin/support/thread?id='+encodeURIComponent(selected));
  if(seq!==supportAdminSequence||view!=='admin'||adminPage!=='support'||supportAdminSelected!==selected||!$('supportAdminHistory'))return;
  $('supportAdminTitle').textContent=t('Обращение')+' #'+selected.slice(-6);
  $('supportAdminReply').disabled=false;enableSend($('supportAdminReply'),$('supportAdminSend'),supportAdminSendBusy);
  wfSupportChime.opened(selected,result.unread);
  const messageSig=JSON.stringify([selected,result.messages]);
  if(messageSig!==supportAdminMessagesFingerprint){supportAdminMessagesFingerprint=messageSig;const history=$('supportAdminHistory');history.innerHTML=supportMessageMarkup(result.messages,'admin');history.scrollTop=history.scrollHeight}
  const last=result.messages.at(-1)?.id||0;
  if(result.unread&&last&&supportAdminRead.get(selected)!==last&&view==='admin'&&adminPage==='support'&&selected===supportAdminSelected){
   await api('admin/support/read',{thread:selected,last});supportAdminRead.set(selected,last);wfSupportChime.read(selected);
  }
  if(adminLoadError&&$('supportAdminFeedback')){adminLoadError=false;$('supportAdminFeedback').textContent=''}
 }catch(e){if(seq===supportAdminSequence&&$('supportAdminFeedback')){adminLoadError=true;$('supportAdminFeedback').textContent=e.message}}
 finally{if(seq===supportAdminSequence)supportAdminBusy=false}
}
if(!supportIsAdmin&&$('liveSupport')){
 $('liveSupport').hidden=false;
 $('supportToggle').onclick=()=>supportSetGuestOpen(!supportOpen);
 $('supportClose').onclick=()=>supportSetGuestOpen(false);
 $('supportQuestion').oninput=()=>{enableSend($('supportQuestion'),$('supportSend'),guestSendBusy);$('supportFeedback').textContent=''};
 enterToSend($('supportQuestion'),$('supportForm'),$('supportSend'));
 $('supportForm').onsubmit=async e=>{
  e.preventDefault();const select=$('supportQuestion'),text=select.value.trim();if(!text||guestSendBusy||select.disabled)return;
  guestSendBusy=true;$('supportSend').disabled=true;
  try{await api('support/message',{text});if(select.value.trim()===text)select.value='';$('supportFeedback').textContent='';await refreshGuestSupport()}
  catch(err){$('supportFeedback').textContent=err.message}
  finally{guestSendBusy=false;enableSend(select,$('supportSend'),false)}
 };
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&supportOpen)supportSetGuestOpen(false)});
 refreshGuestSupport();
 setInterval(refreshGuestSupport,3000)
}else if(supportIsAdmin){
 window.addEventListener('DOMContentLoaded', () => refreshAdminSupport(), {once:true});
 window.addEventListener('hashchange', () => refreshAdminSupport());
 setInterval(refreshAdminSupport,3000)
}
