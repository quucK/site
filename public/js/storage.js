// Server is now the only writable source of shared catalog data.
// Admin authorization and buyer ownership are checked by the server.
const DEMO_INFORMATION=Object.freeze({
 none:'Не выбрано',check:'Требуется проверка доступности',unpaid:'Оплата недоступна',not_ticket:'Заявка не является билетом'
});
let sessionInfo=null,sessionPromise=null;
async function loadSession(){
 if(location.protocol==='file:')throw new Error('Откройте сайт через start.bat: http://127.0.0.1:8000.');
 if(sessionInfo)return sessionInfo;
 if(!sessionPromise)sessionPromise=fetch('/api/session',{credentials:'same-origin',cache:'no-store'}).then(async r=>{
  if(!r.ok)throw new Error('Не удалось открыть сессию.');
  sessionInfo=await r.json();return sessionInfo;
 }).finally(()=>{sessionPromise=null});
 return sessionPromise;
}
async function api(path,body){
 const session=await loadSession();
 let response;
 try{
  response=await fetch('/api/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json','X-Wayfar-Client':'1','X-CSRF-Token':session.csrf},body:body===undefined?undefined:JSON.stringify(body)})
 }catch{throw new Error('Нет соединения с сервером. Запустите start.bat.')}
 const data=await response.json();
 if(!response.ok){
  const err=new Error(data.error||'Ошибка сервера.');err.status=response.status;err.data=data;
  if(response.status===401||(response.status===403&&path.startsWith('admin/')&&session.admin&&!data.error?.includes('ограничен')&&data.error==='Требуется вход администратора.')){
   sessionInfo=null;location.replace('/#air');location.reload();
  }
  throw err;
 }
 return data;
}
