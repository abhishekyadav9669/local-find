import {useFeedbackState} from '../../feedback/useFeedbackState';
import {useEffect,useRef,useState} from 'react';
import presets from '../../../../shared/photoStudioPresets.json';
import cleanupPresets from '../../../../shared/photoCleanupPresets.json';
import cleanupControls from '../../../../shared/photoCleanupControls.json';
import {shopApi} from './shopApi';
import useUnsavedChanges from '../../workspace/useUnsavedChanges';
import './photo-studio.css';

const styleTemplates=presets.filter(preset=>!preset.legacy);
const initialTemplateCount=6;
const promptIdeas=[
  ['Soft window light','Use soft directional light from the left and a gentle shadow. Keep the product in focus, especially the original label.'],
  ['Stone pedestal','Restage the product on a matte limestone pedestal. Use layered shadows and keep the full silhouette clearly in frame.'],
  ['White catalogue','Center the complete product on pure white, use even lighting and leave clean space around the edges.'],
  ['Dark rim light','Use a rich charcoal set with subtle edge lighting. Keep the front face bright enough to show every visible detail.'],
  ['Gloss control','Use broad, soft reflections to reduce glare on glossy or glass surfaces while retaining their real material.'],
  ['Fabric detail','Use gentle side light to bring out the actual fabric and stitching. Keep the colour and texture true to the photo.'],
  ['Label focus','Keep the original packaging square to the viewer with even light and sharply readable details.'],
  ['Shelf ready','Place the product in a clean, softly lit retail shelf setting, leaving the full packaging and label visible.'],
  ['Hindi example','Product ko ek premium studio set par rakho. Side se soft light aur halki shadow do. Product ka asli colour, shape aur label saaf rakho.'],
];
const wait=(ms,signal)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(done,ms);
  function done(){signal.removeEventListener('abort',cancel);resolve();}
  function cancel(){clearTimeout(timer);reject(new DOMException('Cancelled','AbortError'));}
  signal.addEventListener('abort',cancel,{once:true});if(signal.aborted)cancel();
});
async function prepareUpload(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw new Error('Choose a JPEG, PNG or WebP photograph up to 12 MB.');
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();image.src=url;await image.decode();
    if(image.width*image.height>24000000||Math.min(image.width,image.height)<160)throw new Error('Choose a clear photo between 160 pixels and 24 megapixels.');
    const scale=Math.min(1,1600/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('This photo could not be prepared. Try another photo.');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.94,.86,.76,.65]){const data=canvas.toDataURL('image/jpeg',quality);if(data.length<1350000)return data;}
    throw new Error('This photo is too detailed to upload. Try a smaller image.');
  }finally{URL.revokeObjectURL(url);}
}

export default function PhotoStudio({shopId,productId,productName='',productCategory='',value,onChange,onBusyChange}){
  const [options,setOptions]=useState(null),[revision,setRevision]=useState(0);
  const [checkingSetup,setCheckingSetup]=useState(false);
  const [original,setOriginal]=useState(value.photoOriginalUrl||value.imageUrl||'');
  const [mode,setMode]=useState('ai'),[preset,setPreset]=useState('catalogue');
  const [style,setStyle]=useState('white'),[color,setColor]=useState('#c8d8c9'),[prompt,setPrompt]=useState('');
  const [showAllTemplates,setShowAllTemplates]=useState(false);
  const [framing,setFraming]=useState('balanced'),[shadow,setShadow]=useState('auto'),[edge,setEdge]=useState('clean');
  const [preview,setPreview]=useState(null),[history,setHistory]=useState([]);
  const [busy,setBusy]=useState(false),[phase,setPhase]=useState(''),[pendingResult,setPendingResult]=useState(false),[pendingSubmission,setPendingSubmission]=useState(false);
  const [error,setError]=useFeedbackState('error',''),[notice,setNotice]=useFeedbackState('success','');
  const [originalLoading,setOriginalLoading]=useState(Boolean(productId));
  const operation=useRef(null),version=useRef(0),working=useRef(false),job=useRef(null),submission=useRef(null),previewPanel=useRef(null);
  useUnsavedChanges(Boolean(prompt.trim())||pendingResult||pendingSubmission||Boolean(preview&&preview.imageUrl!==value.imageUrl),busy);

  useEffect(()=>{
    const controller=new AbortController(),initialVersion=version.current;
    shopApi('/photo-studio/options/'+shopId,{signal:controller.signal}).then(data=>{
      setOptions(data);setStyle(data.styles?.[0]||'white');
    }).catch(e=>{if(e.name!=='AbortError')setError(e.message);});
    if(productId)shopApi('/photo-studio/original/'+productId,{signal:controller.signal}).then(data=>{
      if(version.current===initialVersion)setOriginal(data.imageUrl);
    }).catch(e=>{if(e.name!=='AbortError'&&version.current===initialVersion)setError('Original photo could not be loaded. Upload a photo to continue.');})
      .finally(()=>{if(!controller.signal.aborted)setOriginalLoading(false);});
    return()=>{controller.abort();version.current+=1;operation.current?.abort();};
  },[shopId,productId,revision,setError]);
  useEffect(()=>{onBusyChange?.(busy);return()=>onBusyChange?.(false);},[busy,onBusyChange]);

  const resetRequest=()=>{submission.current=null;setPreview(null);setNotice('');setError('');};
  const upload=async file=>{
    if(!file||working.current||pendingResult||pendingSubmission)return;
    const controller=new AbortController();operation.current=controller;const current=++version.current;
    working.current=true;setBusy(true);setPhase('Preparing your upload');setError('');setNotice('');
    try{
      const imageUrl=await prepareUpload(file);
      if(controller.signal.aborted||version.current!==current)return;
      setOriginal(imageUrl);setPreview(null);setHistory([]);job.current=null;submission.current=null;
      onChange({imageUrl,photoOriginalUrl:imageUrl,photoStyle:'original'});
    }catch(e){if(!controller.signal.aborted&&version.current===current)setError(e.message||'This photo could not be opened. Try another image.');}
    finally{if(version.current===current){working.current=false;setBusy(false);}}
  };

  const refreshOptions=()=>shopApi('/photo-studio/options/'+shopId).then(data=>{
    setOptions(data);
    setStyle(current=>data.styles?.includes(current)?current:data.styles?.[0]||'white');
  });
  const checkSetup=async()=>{
    setCheckingSetup(true);
    setError('');
    try{await refreshOptions();}
    catch(error){setError(error.message);}
    finally{setCheckingSetup(false);}
  };
  const generate=async()=>{
    if(working.current)return;
    const controller=new AbortController();operation.current=controller;const current=++version.current;
    working.current=true;setBusy(true);setNotice('');setError('');setPhase(job.current?'Checking your photo':'Preparing your photo');
    try{
      if(!job.current){
        if(!submission.current)submission.current={shopId,imageUrl:original,mode,style,framing,shadow,edge,preset,prompt,color,productName,productCategory,requestId:crypto.randomUUID()};
        setPendingSubmission(true);
        const accepted=await shopApi('/photo-studio/jobs',{method:'POST',signal:controller.signal,body:submission.current});
        job.current={id:accepted.id,mode:submission.current.mode,style:submission.current.style,preset:submission.current.preset};
        setPendingSubmission(false);setPendingResult(true);setOptions(o=>({...o,remaining:accepted.remaining}));
      }
      const activeJob=job.current;
      const deadline=Date.now()+(activeJob.mode==='ai'?(options?.ai?.timeoutMs||180000)+30000:110000);
      while(Date.now()<deadline){
        await wait(1200,controller.signal);
        const result=await shopApi('/photo-studio/jobs/'+activeJob.id,{signal:controller.signal});
        if(controller.signal.aborted||version.current!==current)return;
        if(result.status==='failed'){
          job.current=null;submission.current=null;setPendingResult(false);
          throw new Error(result.message||'Photo editing failed. Please try again.');
        }
        if(result.status==='done'){
          const next={...result,id:activeJob.id,mode:activeJob.mode,style:activeJob.mode==='ai'?'ai':activeJob.style,preset:activeJob.preset};
          setPreview(next);setHistory(items=>[next,...items.filter(item=>item.id!==next.id)].slice(0,3));
          job.current=null;submission.current=null;setPendingResult(false);
          setNotice('Preview ready. Compare the product with your original before using it.');
          previewPanel.current?.scrollIntoView({block:'nearest'});
          return;
        }
        setPhase(result.phase||'Finishing your photo');
      }
      throw new Error('Your photo is taking longer than expected. Use “Check result” to reconnect to the same request.');
    }catch(e){
      if(e.name!=='AbortError'&&version.current===current){
        if(e.status===404){job.current=null;submission.current=null;setPendingResult(false);setPendingSubmission(false);}
        else if(e.status&&e.status<500&&!job.current){submission.current=null;setPendingSubmission(false);}
        setError(e.message);refreshOptions().catch(()=>{});
      }
    }finally{if(version.current===current){working.current=false;setBusy(false);}}
  };

  const apply=result=>{
    onChange({imageUrl:result.imageUrl,photoOriginalUrl:original,photoStyle:result.style});
    setNotice('Photo selected. Save the product to publish it on your website.');
  };
  const useOriginal=()=>{
    onChange({imageUrl:original,...(original.startsWith('data:')?{photoOriginalUrl:original}:{}),photoStyle:'original'});
    setNotice('Original selected. Save the product to apply it.');
  };
  const aiReady=Boolean(options?.enabled&&options?.aiEnabled&&options?.ai?.ready);
  const localReady=Boolean(options?.enabled&&options?.ready);
  const locked=busy||pendingResult||pendingSubmission;
  const selectedPreset=styleTemplates.find(item=>item.id===preset)||styleTemplates[0];
  const visibleTemplates=showAllTemplates?styleTemplates:styleTemplates.slice(0,initialTemplateCount);
  const visibleBackgrounds=cleanupPresets.filter(item=>!options?.styles||options.styles.includes(item.id));
  const maxPrompt=options?.ai?.maxPromptLength||1200;
  const resultSelected=Boolean(preview&&preview.imageUrl===value.imageUrl);
  const hasEditablePhoto=original.startsWith('data:');
  const canGenerate=Boolean(hasEditablePhoto&&options?.remaining&&(mode==='ai'?aiReady:localReady));
  const storedEdit=value.photoStyle&&value.photoStyle!=='original'&&value.imageUrl;
  const previewLabel=preview?.mode==='ai'?(styleTemplates.find(item=>item.id===preview.preset)?.name||'AI edit'):(cleanupPresets.find(item=>item.id===preview?.style)?.name||'Background cleanup');
  const transparentPreview=(preview?.style||value.photoStyle)==='transparent';
  const generationLabel=busy?'Creating your photo':pendingResult?'Check result':pendingSubmission?'Reconnect request':mode==='ai'?'Create AI photo':'Clean up background';

  return <section className="ps-root sd-span-all" aria-label="Product photograph" aria-busy={busy}>
    <header className="ps-heading">
      <h3>Product Photo Studio</h3>
      <p>Style your own product photo for your shop listing.</p>
    </header>

    <div className="ps-workspace">
      <div className="ps-preview-panel" ref={previewPanel}>
        <div className="ps-section-heading">
          <h4>Original & preview</h4>
        </div>
        <label className={'ps-upload-label'+(locked?' ps-disabled':'')}>
          <span className="ps-upload-icon" aria-hidden="true">↑</span>
          <span>
            <strong>{original?'Replace product photo':'Upload a product photo'}</strong>
            <small>JPEG, PNG or WebP · Up to 12 MB</small>
          </span>
          <input type="file" aria-label="Upload product photograph" accept="image/jpeg,image/png,image/webp" disabled={locked} onChange={e=>{upload(e.target.files?.[0]);e.target.value='';}}/>
        </label>
        <div className="ps-comparison">
          <figure>
            <div className={'ps-photo'+(original?'':' ps-empty')}>
              {originalLoading?<p>Loading original…</p>:original?<img src={original} alt="Original product photograph"/>:<p>Upload a photo to begin</p>}
            </div>
            <figcaption>Original</figcaption>
          </figure>
          <figure>
            <div className={'ps-photo'+(preview||storedEdit?(transparentPreview?' ps-checkerboard':''):' ps-empty')}>
              {busy?<div className="ps-progress" role="status"><span className="ps-spinner"/><strong>{phase}</strong></div>
                :preview?<img src={preview.imageUrl} alt="Professional product photo preview"/>
                :storedEdit?<img src={value.imageUrl} alt="Currently selected product photo"/>
                :<p>Edited photo appears here</p>}
            </div>
            <figcaption>{resultSelected?'Selected photo':'Preview'}{preview&&<small>{previewLabel} · {preview.width} × {preview.height}</small>}</figcaption>
          </figure>
        </div>
        {history.length>1&&<div className="ps-history" aria-label="Recent photo previews">
          <span>Recent previews</span>
          <div>{history.map((item,index)=><button key={item.id} type="button" disabled={locked} aria-label={'View recent preview '+(index+1)} aria-pressed={preview?.id===item.id} onClick={()=>setPreview(item)}><img src={item.imageUrl} alt=""/></button>)}</div>
        </div>}
        {original&&<div className="ps-choices">
          {preview&&<button type="button" className="sd-primary" disabled={locked||resultSelected} onClick={()=>apply(preview)}>{resultSelected?'Photo selected':'Use this photo'}</button>}
          <button className="sd-secondary" type="button" disabled={locked||originalLoading} onClick={useOriginal}>Keep original</button>
        </div>}
        {preview?.warning&&<p className="ps-review-note">{preview.warning}</p>}
        {notice&&<p className="ps-success" role="status">{notice}</p>}
      </div>

      <div className="ps-edit-panel">
        <div className="ps-mode-tabs" role="tablist" aria-label="Photo editing mode">
          <button type="button" id="ps-ai-tab" role="tab" aria-controls="ps-ai-panel" aria-selected={mode==='ai'} disabled={locked} onClick={()=>{setMode('ai');resetRequest();}}>AI styles</button>
          <button type="button" id="ps-cleanup-tab" role="tab" aria-controls="ps-cleanup-panel" aria-selected={mode==='background'} disabled={locked} onClick={()=>{setMode('background');resetRequest();}}>Background cleanup</button>
        </div>
        {!options&&<p className="ps-message">{error?'Photo options could not be loaded.':'Loading photo options…'} {error&&<button className="sd-text-button" type="button" onClick={()=>{setError('');setRevision(n=>n+1);}}>Try again</button>}</p>}

        {mode==='ai'?<div id="ps-ai-panel" role="tabpanel" aria-labelledby="ps-ai-tab">
          <div className="ps-section-heading"><h4>Choose a photo style</h4><span>Visual references</span></div>
          <fieldset id="ps-template-grid" className="ps-preset-grid" disabled={locked}><legend className="ps-sr-only">Photo style</legend>
            {visibleTemplates.map(item=><button type="button" key={item.id} aria-pressed={preset===item.id} className={'ps-preset'+(preset===item.id?' active':'')} onClick={()=>{setPreset(item.id);resetRequest();}}>
              <img className="ps-reference" src={'/photo-studio/'+item.id+'.webp'} alt="" width="480" height="480"/>
              <span className="ps-preset-copy"><small>{item.usage}</small><strong>{item.name}</strong></span>
              {preset===item.id&&<span className="ps-preset-check" aria-hidden="true">✓</span>}
            </button>)}
          </fieldset>
          <div className="ps-style-footer">
            <p className="ps-style-description"><strong>{selectedPreset.name}</strong> {selectedPreset.description}</p>
            <button type="button" className="sd-text-button" aria-expanded={showAllTemplates} aria-controls="ps-template-grid" onClick={()=>setShowAllTemplates(current=>!current)}>{showAllTemplates?'Show fewer templates':`Show ${styleTemplates.length-initialTemplateCount} more templates`}</button>
          </div>
          {preset==='brand'&&<label className="ps-colour">Set colour<input type="color" value={color} disabled={locked} onChange={e=>{setColor(e.target.value);resetRequest();}}/><span>{color.toUpperCase()}</span></label>}
          <details className="ps-customize" open={prompt ? true : undefined}>
            <summary>Custom instructions <span>Optional</span></summary>
            <div className="ps-prompt-box">
              <label className="ps-sr-only" htmlFor="product-photo-prompt">Custom photo instructions</label>
              <textarea id="product-photo-prompt" name="photoPrompt" maxLength={maxPrompt} rows={3} value={prompt} disabled={locked} placeholder="Describe the lighting, framing or setting in English or Hindi." onChange={e=>{setPrompt(e.target.value);resetRequest();}}/>
              <div className="ps-prompt-footer"><span>{prompt.length} / {maxPrompt}</span>{prompt&&<button type="button" className="sd-text-button" disabled={locked} onClick={()=>{setPrompt('');resetRequest();}}>Clear</button>}</div>
            </div>
          </details>
          <fieldset className="ps-prompt-ideas" disabled={locked}><legend>Prompt ideas</legend>
            {promptIdeas.map(([label,text])=><button key={label} type="button" aria-pressed={prompt===text} onClick={()=>{setPrompt(text);resetRequest();}}>{label}<span aria-hidden="true"> +</span></button>)}
          </fieldset>
          {options&&!aiReady&&<div className="ps-message">
            <span role="status">{!options.enabled?'Photo studio is turned off.':options.aiEnabled===false?'AI editing is turned off by the administrator.':`AI photo editing is not set up yet. Ask the administrator to check ${options.ai?.providerLabel||'the image service'} on the backend.`}</span>{' '}
            <button className="sd-text-button" type="button" disabled={locked||checkingSetup} onClick={checkSetup}>{checkingSetup?'Checking setup…':'Check setup again'}</button>
          </div>}
          {aiReady&&<p className="ps-disclosure">Creating a preview sends your photo and instructions to {options.ai?.providerLabel||'the image service'}.</p>}
        </div>:<div id="ps-cleanup-panel" role="tabpanel" aria-labelledby="ps-cleanup-tab">
          <div className="ps-section-heading"><h4>Choose a background</h4><span>Local editing</span></div>
          <fieldset className="ps-styles" disabled={locked}><legend className="ps-sr-only">Background finish</legend>
            {visibleBackgrounds.map(item=><button type="button" key={item.id} aria-pressed={style===item.id} className={style===item.id?'active':''} onClick={()=>{setStyle(item.id);resetRequest();}}>
              <span className={'ps-swatch'+(item.id==='transparent'?' ps-checkerboard':'')} style={{backgroundColor:item.id==='custom'?color:item.background,backgroundImage:item.gradientEnd?`linear-gradient(135deg, ${item.background}, ${item.gradientEnd})`:undefined}}>
                <img src="/photo-studio/cleanup-sample.webp" alt="" width="180" height="180"/>
              </span>
              <span className="ps-preset-copy"><strong>{item.name}</strong><small>{item.description}</small></span>
              {style===item.id&&<span className="ps-preset-check" aria-hidden="true">✓</span>}
            </button>)}
          </fieldset>
          {style==='custom'&&<label className="ps-colour">Background colour<input type="color" value={color} disabled={locked} onChange={e=>{setColor(e.target.value);resetRequest();}}/><span>{color.toUpperCase()}</span></label>}
          <div className="ps-cleanup-settings">
            <label>Product framing<select value={framing} disabled={locked} onChange={e=>{setFraming(e.target.value);resetRequest();}}>{cleanupControls.framing.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
            <label>Contact shadow<select value={style==='transparent'?'none':shadow} disabled={locked||style==='transparent'} onChange={e=>{setShadow(e.target.value);resetRequest();}}>{cleanupControls.shadows.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
            <label>Edge finish<select value={edge} disabled={locked} onChange={e=>{setEdge(e.target.value);resetRequest();}}>{cleanupControls.edges.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
          </div>
          <p className="ps-disclosure">Removes and replaces the background on this server. {style==='transparent'?'Exports a transparent PNG.':'Exports a square JPEG.'}</p>
          {options&&!localReady&&<p className="ps-message">{!options.enabled?'Photo studio is turned off.':'Background cleanup is not set up on this server.'}</p>}
        </div>}
        <div className="ps-actions">
          <button className="sd-primary" type="button" disabled={busy||originalLoading||(!pendingResult&&!pendingSubmission&&!canGenerate)} onClick={generate}>{generationLabel} <span aria-hidden="true">↗</span></button>
          {options&&<span>{options.remaining} of {options.dailyLimit} previews left today</span>}
        </div>
        {pendingResult&&!busy&&<p className="ps-message">Use Check result to resume this preview.</p>}
        {pendingSubmission&&!busy&&<p className="ps-message">Reconnect to check the same request. <button type="button" className="sd-text-button" onClick={()=>{if(window.confirm('Discard this request? A preview already accepted by the server may still count towards your allowance.')){submission.current=null;setPendingSubmission(false);setError('');}}}>Discard request</button></p>}
        {original&&!hasEditablePhoto&&<p className="ps-message">Upload a photo from your device to edit it.</p>}
        {error&&<p className="ps-error" role="alert">{error}</p>}
      </div>
    </div>
  </section>;
}
