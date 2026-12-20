const {parentPort}=require('node:worker_threads');
const {processPhoto}=require('./processor');
parentPort.on('message',async({id,buffer,options})=>{
  try{const result=await processPhoto(Buffer.from(buffer),options,phase=>parentPort.postMessage({id,phase}));parentPort.postMessage({id,result});}
  catch(error){parentPort.postMessage({id,error:error.message});}
});
