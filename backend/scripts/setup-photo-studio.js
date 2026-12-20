const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {Readable}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const {createWriteStream}=require('node:fs');
async function main(){
  const dir=path.join(__dirname,'../photos/models');await fs.mkdir(dir,{recursive:true});
  const target=path.join(dir,'u2net.onnx'),temp=target+'.download';
  try{const existing=await fs.readFile(target);if(createHash('md5').update(existing).digest('hex')==='60024c5c889badc19c04ad937298a77b'){console.log('Photo model is ready.');return;}}catch{}
  console.log('Downloading U²-Net photo model (about 176 MB)...');
  const response=await fetch('https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net.onnx',{signal:AbortSignal.timeout(300000)});
  if(!response.ok)throw new Error('Model download failed: '+response.status);
  await pipeline(Readable.fromWeb(response.body),createWriteStream(temp));
  const data=await fs.readFile(temp);if(createHash('md5').update(data).digest('hex')!=='60024c5c889badc19c04ad937298a77b')throw new Error('Photo model checksum failed. Please run setup again.');
  await fs.rename(temp,target);
  const license=await fetch('https://raw.githubusercontent.com/xuebinqin/U-2-Net/master/LICENSE');if(!license.ok)throw new Error('License download failed.');await fs.writeFile(path.join(dir,'U2NET-LICENSE.txt'),await license.text());
  console.log('Photo model installed. Photos will be processed locally.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
