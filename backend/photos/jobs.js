const {Worker}=require('node:worker_threads');
const path=require('node:path');
let worker,current;
function run(buffer,options,onProgress){
  if(current)throw Object.assign(new Error('Photo studio is busy. Please try again shortly.'),{status:429});
  return new Promise((resolve,reject)=>{
    if(!worker){
      worker=new Worker(path.join(__dirname,'worker.js'));worker.unref();
      const ownedWorker=worker;
      worker.on('message',message=>{
        if(worker!==ownedWorker)return;
        if(!current||message.id!==current.id)return;
        if(message.phase)return current.onProgress(message.phase);
        const task=current;current=null;clearTimeout(task.timer);
        if(message.error)task.reject(new Error(message.error));else task.resolve(message.result);
      });
      worker.on('error',error=>{if(worker!==ownedWorker)return;if(current){clearTimeout(current.timer);current.reject(error);current=null;}worker=null;});
      worker.on('exit',()=>{if(worker!==ownedWorker)return;if(current){clearTimeout(current.timer);current.reject(new Error('Photo processing stopped. Please try again.'));current=null;}worker=null;});
    }
    const id=require('node:crypto').randomUUID();
    const timer=setTimeout(()=>{const task=current;current=null;const old=worker;worker=null;old?.terminate();task?.reject(new Error('This photo took too long. Try a smaller, clearer photo.'));},90000);
    current={id,resolve,reject,onProgress,timer};worker.postMessage({id,buffer,options});
  });
}
module.exports={run,isBusy:()=>Boolean(current)};
