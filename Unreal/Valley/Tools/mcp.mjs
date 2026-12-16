import {readFileSync} from 'node:fs';
import {resolve,basename,parse,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const url='http://127.0.0.1:18759/mcp';
let sid, id=0,version='2025-11-25';
async function rpc(method,params={},notify=false){
 const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream'};
 if(sid)headers['Mcp-Session-Id']=sid;
 if(id)headers['MCP-Protocol-Version']=version;
 const res=await fetch(url,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',...notify?{}:{id:++id},method,params}),signal:AbortSignal.timeout(160000)});
 sid=res.headers.get('Mcp-Session-Id')||sid;
 if(notify&&res.ok){await res.text();return;}
 const raw=await res.text();
 if(!res.ok)throw Error(res.status+raw.slice(0,500));
 let r=JSON.parse(raw.startsWith('event:')||raw.startsWith('data:')?raw.split('\n').filter(x=>x.startsWith('data:')).at(-1).slice(5):raw);
 if(r.error)throw Error(JSON.stringify(r.error));
 return r.result;
}
async function main(){
const init=await rpc('initialize',{protocolVersion:version,capabilities:{},clientInfo:{name:'ValleyLocal',version:'1.0'}});
version=init.protocolVersion;
await rpc('notifications/initialized',{},true);
const py='editor_toolset.toolsets.python_scripting.PythonScriptingTools';
async function call(toolset_name,tool_name,args){
 const r=await rpc("tools/call",{name:"call_tool",arguments:{toolset_name,tool_name,arguments:args}});
 if(r.isError) throw Error(r.content[0].text);
 return r.structuredContent?.returnValue??r.content[0].text;
}
const [op,...argv]=process.argv.slice(2);
try{
 if(op==='status'){
  const tools=(await rpc('tools/list')).tools.map(t=>t.name);
  if(!tools.includes('call_tool'))throw Error('UE editor tool dispatcher unavailable');
  const result=await call(py,'execute_python',{script:{language:'Python',content:`
import unreal as u
world=u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world()
actors=u.get_editor_subsystem(u.EditorActorSubsystem).get_all_level_actors()
surfaces=[]
for actor in actors:
    if not actor.get_actor_label().startswith('Valley | '):continue
    comp=actor.get_component_by_class(u.StaticMeshComponent)
    if not comp:continue
    mesh=comp.get_editor_property('static_mesh')
    mat=comp.get_material(0)
    if mesh and mesh.get_path_name().startswith('/Game/Valley/Meshes/'):
        surfaces.append([actor.get_actor_label(),mesh.get_path_name(),mesh.get_num_triangles(0),mat.get_name() if mat else None])
[u.Paths.convert_relative_path_to_full(u.Paths.get_project_file_path()),world.get_path_name(),surfaces]
`}});
  const [project,world,rows]=typeof result==='string'?JSON.parse(result):result;
  if(relative(fileURLToPath(new URL('../Valley.uproject',import.meta.url)),project))
   throw Error('Unexpected UE project: '+project);
  if(argv[0]&&world!=='/Game/Valley/'+argv[0]+'.'+argv[0])throw Error('Unexpected level: '+world);
  const meshes=rows.map(([actor,asset,triangles,material])=>({actor,asset,triangles,material}));
  console.log(JSON.stringify({time:new Date().toISOString(),url,server:init.serverInfo,protocol:version,tools,project,world,meshes},null,2));
 }else if(op==='symbols'){
  for(const name of argv){
   const msg=await call(py,'get_symbol',{name});
   console.log(name,String(msg).split('\n').filter(s=>s.includes('(')||s.includes('->')).slice(0,5).join(' ').slice(0,370));
  }
 }else if(op==='mesh'){
  const sourceFile=resolve(argv[0]||'src/terrain/valley.glb');
  console.log(await call('EditorToolset.StaticMeshToolset','ImportFile',{folderPath:'/Game/Valley/Meshes',assetName:parse(sourceFile).name,sourceFile,bImportMaterials:false,bImportTextures:false,bCombineMeshes:false,bSave:true,bRecomputeNormals:false,bImportCollision:false}));
 }else if(op==='textures'){
  for(const rel of argv){
   const name=parse(basename(rel)).name;
   console.log(await call('EditorToolset.TextureToolset','ImportFile',{folderPath:'/Game/Valley/Textures',assetName:'T_'+name,sourceFile:resolve(rel),bSave:true}));
  }
 }else if(op==='vault'){
  const phases={
   bake:[['vault_optics.py'],['vault_interior.py'],['vault_light.py','install=False']],
   apply:[['vault_import.py','mirror=False'],['vault_light.py','install=True'],
     ['capture.py','mirror=True'],['vault_import.py','mirror=True'],['capture.py','mirror=False']]
  };
  if(!Object.hasOwn(phases,argv[0]))throw Error('Use vault bake or vault apply');
  if(argv[0]==='bake')await import('../../../tools/blender/vault-rays.mjs');
  const guard="import unreal as u\nassert u.get_editor_subsystem(u.UnrealEditorSubsystem).get_editor_world().get_path_name() == '/Game/Valley/Xuanfang.Xuanfang'\n";
  for(const [file,flag=''] of phases[argv[0]]){
   const content=guard+flag+'\n'+readFileSync(new URL(file,import.meta.url),'utf8');
   console.log(file,await call(py,'execute_python',{script:{language:'Python',content}}));
  }
 }else if(op==='run'||op==='mirror'){
  const world=argv[op==='mirror'?0:1];
  if(world&&!['Lahai','Xuanfang','Rinascita'].includes(world))throw Error('Unknown level '+world);
  const content=op==='mirror'
   ?'mirror=True\n'+readFileSync(new URL('capture.py',import.meta.url),'utf8')
   :readFileSync(argv[0],'utf8');
  console.log(await call(py,'execute_python',{script:{language:'Python',content:
    world?'valley_name='+JSON.stringify(world)+'\n'+content:content}}));
 }else if(op==='close'){
  console.log(await call('EditorToolset.EditorAppToolset','ExitEditor',{bDiscardUnsavedChanges:false}));
 }else console.log(init.serverInfo);
}finally{
 if(sid) await fetch(url,{method:'DELETE',headers:{'Mcp-Session-Id':sid,'MCP-Protocol-Version':version}}).catch(()=>{});
}
}
main().catch(err=>{
 console.error(err.cause?.message ?? err.message);
 process.exitCode=1;
});
