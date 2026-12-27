'use strict';
const form=document.getElementById('adminLogin'),button=document.getElementById('loginSubmit'),message=document.getElementById('loginError');
form.addEventListener('submit',async e=>{
 e.preventDefault();button.disabled=true;message.hidden=true;
 try{
  const info=await fetch('/api/session',{credentials:'same-origin',cache:'no-store'});
  if(!info.ok)throw new Error('Не удалось открыть сессию.');
  const session=await info.json();
  const result=await fetch('/api/admin/login',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Wayfar-Client':'1','X-CSRF-Token':session.csrf},body:JSON.stringify({username:form.elements.username.value,password:form.elements.password.value})});
  const data=await result.json();if(!result.ok)throw new Error(data.error||'Не удалось войти.');
  form.elements.password.value='';location.replace('/#admin');
 }catch(err){message.textContent=err.message;message.hidden=false;button.disabled=false}
});
