import { WorkflowGraph as GraphSchema, type WorkflowGraph, type WorkflowNode } from "@openbot/shared/workflows";
import { IconHierarchy2, IconPlus, IconTrash, IconHistory } from "@tabler/icons-react";
import { useState } from "react";
import { PageSection, PageRows } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Item, ItemContent, ItemTitle, ItemDescription, ItemActions } from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { useDeleteWorkflowVersion, useRestoreWorkflowVersion, useSaveWorkflowRevision, useValidateGraphMutation } from "@/lib/automation/mutations";
import { useWorkflowDetail, useWorkflowRevisions, type WorkflowRevisionRow } from "@/lib/automation/queries";
import { newId } from "@/lib/new-id";

const kinds=["tool","condition","approval","delay"] as const;
const labels={en:{tool:"Tool",condition:"Condition",approval:"Approval",delay:"Delay"},bm:{tool:"Alat",condition:"Syarat",approval:"Kelulusan",delay:"Pencetus"}};
const empty:WorkflowGraph={nodes:[],edges:[]};
function parseGraph(value:string):WorkflowGraph {return GraphSchema.parse(JSON.parse(value));}

export function WorkflowEditor({workflowId,initialGraph}:{workflowId:string;initialGraph?:WorkflowGraph}) {
 const detail=useWorkflowDetail({workflowId});
 const revisions=useWorkflowRevisions({workflowId});
 if(detail.isPending||revisions.isPending)return <p role="status" className="py-8 text-sm text-muted-foreground">Loading workflow…</p>;
 if(detail.error||revisions.error)return <p role="alert" className="py-4 text-sm text-destructive">{(detail.error??revisions.error)?.message}</p>;
 const current=detail.data?.workflow.currentRevision??0;
 const versions=revisions.data?.versions??[];
 const saved=versions.find(v=>v.version===current);
 let graph:WorkflowGraph;
 try {if(current>0&&!saved)throw new Error("Current revision unavailable. Refresh before editing.");graph=saved?parseGraph(saved.graph):initialGraph??empty;}
 catch(e){return <p role="alert" className="text-sm text-destructive">{e instanceof Error?e.message:"Invalid saved graph"}</p>;}
 return <Editor key={workflowId} workflowId={workflowId} initialGraph={graph} revision={current} versions={versions}/>;
}

function Editor({workflowId,initialGraph,revision,versions}:{workflowId:string;initialGraph:WorkflowGraph;revision:number;versions:WorkflowRevisionRow[]}) {
 const [language,L]=useState<"en"|"bm">(()=>localStorage.getItem("language")==="bm"?"bm":"en");
 const [graph,G]=useState(initialGraph),[base,B]=useState(revision),[savedGraph,SG]=useState(initialGraph);
 const [selected,S]=useState<string|null>(null),[target,T]=useState(""),[branch,BR]=useState("");
 const [history,H]=useState(false),[notice,N]=useState(""),[validationKey,VK]=useState("");
 const [confirmDelete,CD]=useState<number|null>(null);
 const save=useSaveWorkflowRevision(),restore=useRestoreWorkflowVersion(),remove=useDeleteWorkflowVersion(),validate=useValidateGraphMutation();
 const busy=save.isPending||restore.isPending||remove.isPending;
 const bm=language==="bm",names=labels[language],node=graph.nodes.find(n=>n.id===selected);
 const dirty=JSON.stringify(graph)!==JSON.stringify(savedGraph);
 const serialized=JSON.stringify(graph);
 const position=(n:WorkflowNode,i:number)=>({x:Math.max(0,Math.min(100000,typeof n.config.x==="number"&&Number.isFinite(n.config.x)?n.config.x:24)),y:Math.max(0,Math.min(100000,typeof n.config.y==="number"&&Number.isFinite(n.config.y)?n.config.y:24+i*90))});
 const positions=new Map(graph.nodes.map((n,i)=>[n.id,position(n,i)]));
 const width=Math.max(260,...Array.from(positions.values(),p=>p.x+184)),height=Math.max(260,...Array.from(positions.values(),p=>p.y+84));
 const change=(next:WorkflowGraph)=>{G(next);N("");VK("");};
 const pick=(id:string)=>{S(id);T("");BR("");};
 const add=(kind:WorkflowNode["kind"])=>{const n:WorkflowNode={id:newId(),kind,config:{x:24,y:24+graph.nodes.length*90},outputSchema:{}};change({...graph,nodes:[...graph.nodes,n]});pick(n.id);};
 const applyNode=(id:string,config:Record<string,unknown>,outputSchema:Record<string,unknown>)=>change({...graph,nodes:graph.nodes.map(n=>n.id===id?{...n,config,outputSchema}:n)});
 const discard=()=>{G(savedGraph);S(null);T("");VK("");N("");};
 const doSave=async()=>{try{const result=await save.mutateAsync({workflowId,expectedRevision:base,graph});B(result.revision);SG(graph);N("Saved revision v"+result.revision);}catch{/* mutation error below */}};
 const doRestore=async(version:number)=>{try{const result=await restore.mutateAsync({workflowId,version});G(result.graph);SG(result.graph);B(result.revision);S(null);VK("");N("Restored as v"+result.revision);}catch{/* shown below */}};
 const doValidate=()=>{VK(serialized);validate.mutate({graph});};
 return <section className="min-w-0 space-y-4" dir="ltr" aria-label="Workflow editor">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <div className="min-w-0"><h2 className="text-base font-semibold">{bm?"Editor Aliran Kerja":"Workflow Definition Editor"}</h2><p className="text-xs text-muted-foreground">{bm?"Reka bentuk aliran kerja visual dengan sejarah versi":"Versioned definitions · v"+base}{dirty?" · Unsaved changes":""}</p></div>
   <div className="flex flex-wrap gap-2"><Button className="min-h-11" variant="ghost" aria-label={bm?"Switch to English":"Switch to Bahasa Malaysia"} onClick={()=>{const next=bm?"en":"bm";L(next);localStorage.setItem("language",next);}}>{bm?"EN":"BM"}</Button><Button className="min-h-11" variant="outline" aria-expanded={history} onClick={()=>H(!history)}><IconHistory/>{bm?"Sejarah":"History"}</Button></div>
  </div>
  {revision>base&&<p role="alert" className="text-sm text-destructive">A newer revision exists. Reload before saving this draft.</p>}
  <div className="flex flex-wrap gap-2">{kinds.map(kind=><Button key={kind} variant="outline" className="min-h-11" disabled={busy} aria-label={"Add "+names[kind]} onClick={()=>add(kind)}><IconPlus className="size-4"/>{names[kind]}</Button>)}</div>
  <div className="min-w-0 overflow-auto rounded-lg border bg-muted/20" role="grid" aria-label="Workflow graph canvas" tabIndex={0}>
    <div className="relative" style={{width:"100%",minWidth:width,height}}>
     <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden">{graph.edges.map((e,i)=>{const a=positions.get(e.from),b=positions.get(e.to);return a&&b?<line key={i} role="presentation" x1={a.x+76} y1={a.y+56} x2={b.x+76} y2={b.y} stroke="currentColor" strokeWidth={1.5} className="text-muted-foreground"/>:null;})}</svg>
     {!graph.nodes.length&&<div className="flex h-full flex-col items-center justify-center gap-2 p-5 text-center text-sm text-muted-foreground"><IconHierarchy2 className="size-8"/>{bm?"Tambah nod untuk bermula.":"Add a step to start building."}</div>}
     {graph.nodes.map((n,i)=>{const p=positions.get(n.id)!;return <button key={n.id} type="button" role="button" tabIndex={0} aria-label={"Node "+n.id+": "+names[n.kind]} aria-pressed={n.id===selected} onClick={()=>pick(n.id)} disabled={busy} className={"absolute flex h-14 w-38 items-center gap-2 rounded-lg border bg-card px-3 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring "+(n.id===selected?"border-primary ring-1 ring-primary":"border-border")} style={{left:p.x,top:p.y}}><span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold">{i+1}</span><span className="min-w-0"><span className="block truncate font-medium">{names[n.kind]}</span><span className="block truncate text-xs text-muted-foreground">{n.id.slice(0,6)}</span></span></button>;})}
    </div>
  </div>
  {node?<PageSection className="mt-4" title={bm?"Perincian nod":"Step details"} action={<Button className="min-h-11" variant="ghost" disabled={busy} onClick={()=>{change({nodes:graph.nodes.filter(n=>n.id!==node.id),edges:graph.edges.filter(e=>e.from!==node.id&&e.to!==node.id)});S(null);}}><IconTrash/>{bm?"Padam":"Remove"}</Button>}>
    <div className="space-y-3"><p className="break-all text-xs text-muted-foreground">{node.id}</p>
      <NodeConfig key={node.id+JSON.stringify(node.config)+JSON.stringify(node.outputSchema)} node={node} disabled={busy} onApply={(c,o)=>applyNode(node.id,c,o)}/>
      <label className="block space-y-1 text-sm"><span>{bm?"Sambung nod":"Connect node"}</span><select className="min-h-11 w-full rounded-md border bg-background px-2 text-sm" aria-label="Select target node" value={target} onChange={e=>T(e.target.value)}><option value="">Select target node</option>{graph.nodes.filter(n=>n.id!==node.id).map(n=><option key={n.id} value={n.id}>{names[n.kind]} · {n.id.slice(0,6)}</option>)}</select></label>
      <Input className="min-h-11" aria-label="Branch label (optional)" placeholder="Branch label (optional)" value={branch} onChange={e=>BR(e.target.value)}/>
      <Button className="min-h-11" variant="outline" disabled={!target||busy} onClick={()=>{if(!graph.edges.some(e=>e.from===node.id&&e.to===target&&(e.branch??"")===branch.trim()))change({...graph,edges:[...graph.edges,{from:node.id,to:target,...(branch.trim()?{branch:branch.trim()}: {})}]});T("");BR("");}}>Connect Node</Button>
      {graph.edges.filter(e=>e.from===node.id).map(e=><Item key={e.to+":"+e.branch} size="sm"><ItemContent><ItemTitle className="break-all">{e.to.slice(0,6)}{e.branch?" · "+e.branch:""}</ItemTitle></ItemContent><ItemActions><Button variant="ghost" className="min-h-11" disabled={busy} onClick={()=>change({...graph,edges:graph.edges.filter(x=>x!==e)})}>Disconnect</Button></ItemActions></Item>)}
    </div>
  </PageSection>:<p className="text-xs text-muted-foreground">{bm?"Pilih nod untuk mengubah konfigurasi.":"Select a step to configure it and connect it to another step."}</p>}
  <div className="flex flex-wrap items-center gap-2 border-t pt-4">
    <Button className="min-h-11" variant="outline" aria-label="Validate workflow graph" disabled={validate.isPending||!graph.nodes.length||busy} onClick={doValidate}>{validate.isPending?"Validating…":bm?"Semak":"Validate"}</Button>
    <Button className="min-h-11" aria-label="Save workflow revision" disabled={busy||!dirty||revision>base} onClick={()=>void doSave()}>{save.isPending?"Saving…":bm?"Simpan revisi":"Save revision"}</Button>
    {dirty&&<Button className="min-h-11" variant="ghost" disabled={busy} onClick={discard}>Discard draft</Button>}
  </div>
  <div aria-live="polite" className="space-y-1 text-sm">{notice&&<p>{notice}</p>}{validationKey===serialized&&validate.data&&(validate.data.ok?<p>Graph is valid</p>:<div role="alert" className="text-destructive">{validate.data.errors.map((e,i)=><p key={i}>{e.nodeId?e.nodeId+": ":""}{e.code}</p>)}</div>)}</div>
  {[save.error,restore.error,remove.error,validate.error].filter(Boolean).map((e,i)=><p key={i} role="alert" className="break-words text-sm text-destructive">{e?.message}</p>)}
  {history&&<PageSection className="mt-4" title={bm?"Sejarah versi":"Version history"} description={bm?"Revisi terdahulu tidak boleh diubah.":"Restoring a version creates a new revision. Existing runs are unchanged."}>
    {versions.length?<PageRows>{versions.map((v,i)=><div key={v.id}>{i>0&&<Separator/>}<Item size="sm" className="min-h-14"><ItemContent><ItemTitle>v{v.version}{v.version===base?" · Current":""}</ItemTitle><ItemDescription>{new Date(v.createdAt).toLocaleDateString()}</ItemDescription></ItemContent><ItemActions className="flex-wrap"><Button className="min-h-11" variant="ghost" disabled={busy||dirty||v.version===base} aria-label={"Restore version "+v.version} onClick={()=>void doRestore(v.version)}>Restore</Button><Button className="min-h-11" variant="ghost" disabled={busy||dirty||v.version===base} aria-label={"Delete version "+v.version} onClick={()=>CD(v.version)}>Delete</Button></ItemActions></Item>{confirmDelete===v.version&&<div className="flex flex-wrap items-center gap-2 p-3 text-sm"><span>Delete revision v{v.version}?</span><Button variant="destructive" disabled={busy} className="min-h-11" onClick={()=>remove.mutate({workflowId,version:v.version},{onSuccess:()=>CD(null)})}>Confirm delete</Button><Button variant="ghost" className="min-h-11" onClick={()=>CD(null)}>Cancel</Button></div>}</div>)}</PageRows>:<p className="text-sm text-muted-foreground">No saved versions yet.</p>}
  </PageSection>}
 </section>;
}

function NodeConfig({node,onApply,disabled}:{node:WorkflowNode;onApply:(config:Record<string,unknown>,output:Record<string,unknown>)=>void;disabled:boolean}) {
 const [config,C]=useState(JSON.stringify(node.config,null,2)),[output,O]=useState(JSON.stringify(node.outputSchema,null,2)),[error,E]=useState("");
 const apply=()=>{try{const next=GraphSchema.parse({nodes:[{...node,config:JSON.parse(config),outputSchema:JSON.parse(output)}],edges:[]}).nodes[0]!;onApply(next.config,next.outputSchema);E("");}catch{E("Configuration and output schema must be valid JSON objects.");}};
 return <details className="rounded-lg border p-3"><summary className="min-h-11 cursor-pointer text-sm font-medium">Configuration &amp; output schema</summary><div className="space-y-3"><label className="block space-y-1 text-sm"><span>Configuration (JSON)</span><textarea className="min-h-28 w-full rounded-md border bg-background p-2 font-mono text-xs" value={config} onChange={e=>C(e.target.value)}/></label><label className="block space-y-1 text-sm"><span>Output schema (JSON)</span><textarea className="min-h-20 w-full rounded-md border bg-background p-2 font-mono text-xs" value={output} onChange={e=>O(e.target.value)}/></label>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<Button className="min-h-11" variant="outline" disabled={disabled} onClick={apply}>Apply configuration</Button></div></details>;
}
