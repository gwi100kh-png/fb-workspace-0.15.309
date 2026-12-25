const form=document.querySelector('form'),username=document.querySelector('#username'),password=document.querySelector('#password'),remember=document.querySelector('#remember'),button=document.querySelector('button'),status=document.querySelector('#status');
let edited=false;
form.addEventListener('input',()=>{edited=true;});
const ready=window.crmLogin.remembered().then(saved=>{
 if(saved&&!edited){username.value=saved.username;password.value=saved.password;remember.checked=true;button.focus();}
}).catch(()=>{status.textContent='Не удалось подставить сохранённые данные. Введи их вручную.';});
remember.addEventListener('change',async()=>{if(!remember.checked)try{await window.crmLogin.forget();}catch{status.textContent='Не удалось удалить сохранённые данные. Повтори попытку.';}});
form.addEventListener('submit',async e=>{
 e.preventDefault();for(const control of [button,username,password,remember])control.disabled=true;
 try{await ready;status.textContent='Проверяем доступ…';const result=await window.crmLogin.login(username.value,password.value,remember.checked);status.textContent=result.ok?'Вход выполнен.':result.error;}
 catch{status.textContent='Не удалось связаться с программой.';}finally{for(const control of [button,username,password,remember])control.disabled=false;}
});

