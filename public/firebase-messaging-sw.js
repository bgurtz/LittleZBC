const allowedPath=p=>typeof p==='string'&&(/^\/\?page=announcements(?:&item=[A-Za-z0-9_-]{1,128})?$/.test(p)||['/?page=events','/?page=volunteers','/?page=community','/?page=help','/?page=admin','/?page=dashboard','/?page=children','/?page=children&section=refreshments','/?page=fellowship'].includes(p));
// Firebase web config passed in the registration URL contains public identifiers
// only. The service account and its private key are never sent to this worker.
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const page=allowedPath(event.notification.data?.path)?event.notification.data.path:'/?page=home';
  const url=new URL(page,self.location.origin).href;
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const c of clients){
      if(new URL(c.url).origin===self.location.origin){await c.navigate(url);return c.focus();}
    }
    return self.clients.openWindow(url);
  })());
});
{
  const config=JSON.parse(new URL(self.location.href).searchParams.get('config')||'null');
  if(!config?.projectId)throw new Error('Firebase web configuration is missing');
  {
    importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js','https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js');
    firebase.initializeApp(config);
    const messaging=firebase.messaging();
    messaging.onBackgroundMessage(payload=>{
      const data=payload.data||{};
      return self.registration.showNotification(data.title||'LittleZBC',{
        body:data.body||'A church update is available.',icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',
        data:{path:allowedPath(data.path)?data.path:'/?page=home'}
      });
    });
  }
}
