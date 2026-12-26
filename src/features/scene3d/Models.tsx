import {Component,Suspense,useMemo,type ReactNode} from 'react';
import {Box3,BoxGeometry,CylinderGeometry,Mesh,MeshStandardMaterial,TorusGeometry,Vector3 as ThreeVector3} from 'three';
import {useGLTF} from '@react-three/drei';
import type {Asset,Prop} from '../../domain/types';
import {InformationBoard} from './InformationBoard';
import {modelFit} from './sceneMath';

const boxGeometry=new BoxGeometry(1,1,1),cylinderGeometry=new CylinderGeometry(1,1,1,10),torusGeometry=new TorusGeometry(1,.18,5,16);
const materials={wood:new MeshStandardMaterial({color:'#80654e',roughness:.85}),woodLight:new MeshStandardMaterial({color:'#a58a68',roughness:.86}),metal:new MeshStandardMaterial({color:'#788992',metalness:.35,roughness:.55}),dark:new MeshStandardMaterial({color:'#35323b',roughness:.8}),paper:new MeshStandardMaterial({color:'#d8c7a3',roughness:.95}),cloth:new MeshStandardMaterial({color:'#786987',roughness:1}),glass:new MeshStandardMaterial({color:'#83aeb7',transparent:true,opacity:.5,roughness:.15}),gold:new MeshStandardMaterial({color:'#c6a862',metalness:.45,roughness:.45}),green:new MeshStandardMaterial({color:'#6f957e',roughness:1}),accent:new MeshStandardMaterial({color:'#f2d89b',emissive:'#5a421d',emissiveIntensity:.24})};
type MaterialKey=keyof typeof materials;
const Box=({at=[0,.5,0],size=[1,1,1],mat='wood',opacity=1}:{at?:[number,number,number];size?:[number,number,number];mat?:MaterialKey;opacity?:number})=><mesh geometry={boxGeometry} material={opacity>=1?materials[mat]:undefined} position={at} scale={size} castShadow={opacity>=1} receiveShadow={opacity>=1} renderOrder={opacity<1?20:0} raycast={opacity<1?()=>{}:undefined} dispose={null}>{opacity<1&&<meshStandardMaterial color={materials[mat].color} transparent opacity={Math.max(0,opacity)} depthWrite={false} side={2}/>}</mesh>;
const Cylinder=({at=[0,.5,0],radius=.2,height=.2,mat='metal',rotation=[0,0,0]}:{at?:[number,number,number];radius?:number;height?:number;mat?:MaterialKey;rotation?:[number,number,number]})=><mesh geometry={cylinderGeometry} material={materials[mat]} position={at} rotation={rotation} scale={[radius,height,radius]} castShadow receiveShadow dispose={null}/>;
const Torus=({at=[0,.5,0],size=.2,mat='gold',rotation=[0,0,0]}:{at?:[number,number,number];size?:number;mat?:MaterialKey;rotation?:[number,number,number]})=><mesh geometry={torusGeometry} material={materials[mat]} position={at} rotation={rotation} scale={size} castShadow dispose={null}/>;
const legs=(mat:MaterialKey='wood')=>([-.38,.38] as const).flatMap(x=>[-.32,.32].map(z=><Box key={`${x}:${z}`} at={[x,.34,z]} size={[.08,.68,.08]} mat={mat}/>));

export function ProceduralModel({prop,selected=false,opened=false,openAmount,xray=false,shellOpacity=1,wallDepth=.2}:{prop:Prop;selected?:boolean;opened?:boolean;openAmount?:number;xray?:boolean;shellOpacity?:number;wallDepth?:number}){
 const id=prop.assetId;
 const opening=openAmount??(opened?1:0);
 let shape:ReactNode;
 if(id==='infoBoard'||id==='waterRecord')shape=<InformationBoard prop={prop}/>;
 else if(['desk','table','drawerDesk'].includes(id))shape=<><Box at={[0,.73,0]} size={[1,.12,.9]} mat="woodLight"/>{legs()}{id==='drawerDesk'&&<Box at={[0,.55,0]} size={[.55,.22,.75]} mat="wood"/>}</>;
 else if(id==='chair')shape=<><Box at={[0,.47,0]} size={[.8,.12,.8]} mat="woodLight"/><Box at={[0,.73,-.35]} size={[.8,.54,.12]} mat="wood"/>{legs()}</>;
 else if(['shelf','book','cabinet','storageCabinet','wardrobe'].includes(id))shape=id==='book'?<><Box at={[0,.08,0]} size={[1,.16,1]} mat="paper"/><Box at={[0,.17,0]} size={[1,.04,1]} mat="cloth"/></>:<><Box at={[-.45,.5,0]} size={[.09,1,1]} mat="wood" opacity={shellOpacity}/><Box at={[.45,.5,0]} size={[.09,1,1]} mat="wood" opacity={shellOpacity}/><Box at={[0,.5,-.46]} size={[.9,1,.08]} mat="dark" opacity={shellOpacity}/>{[.06,.32,.62,.94].map(y=><Box key={y} at={[0,y,0]} size={[.9,.07,.92]} mat="woodLight"/>)}{id!=='shelf'&&<group position={[-.43,0,.48]} rotation={[0,-opening*.95,0]}><Box at={[.43,.52,.03]} size={[.86,.9,.06]} mat="wood" opacity={shellOpacity}/><Cylinder at={[.74,.52,.08]} radius={.035} height={.08} rotation={[Math.PI/2,0,0]} mat="gold"/></group>}</>;
 else if(['safe','chest','box','fileBox','drawer','nightstand'].includes(id)){
  const shell=id==='safe'?'metal':'wood';
  shape=<><Box at={[0,.06,0]} size={[.96,.12,.96]} mat={shell} opacity={shellOpacity}/><Box at={[0,.88,0]} size={[.96,.12,.96]} mat={shell} opacity={shellOpacity}/><Box at={[-.44,.47,0]} size={[.08,.75,.96]} mat={shell} opacity={shellOpacity}/><Box at={[.44,.47,0]} size={[.08,.75,.96]} mat={shell} opacity={shellOpacity}/><Box at={[0,.47,-.44]} size={[.88,.75,.08]} mat={shell} opacity={shellOpacity}/>{id==='drawer'||id==='nightstand'?<group position={[0,0,opening*.55]}><Box at={[0,.45,.06]} size={[.82,.5,.76]} mat="woodLight"/><Box at={[0,.48,.51]} size={[.94,.72,.08]} mat="wood" opacity={shellOpacity}/><Cylinder at={[0,.5,.57]} radius={.06} height={.05} rotation={[Math.PI/2,0,0]} mat="gold"/></group>:<group position={[-.47,0,.48]} rotation={[0,-opening*1.1,0]}><Box at={[.47,.48,.03]} size={[.94,.88,.08]} mat={id==='safe'?'dark':'woodLight'} opacity={shellOpacity}/><Cylinder at={[.6,.5,.09]} radius={.11} height={.05} rotation={[Math.PI/2,0,0]} mat="gold"/></group>}</>;
 }
 else if(id==='key')shape=<><Torus at={[-.3,.12,0]} size={.12} rotation={[Math.PI/2,0,0]}/><Box at={[.12,.12,0]} size={[.62,.07,.07]} mat="gold"/><Box at={[.35,.08,.07]} size={[.08,.14,.07]} mat="gold"/><Box at={[.48,.08,.07]} size={[.08,.14,.07]} mat="gold"/></>;
 else if(['diary','letter','note','map','ticket','codeCard','photo','fragment'].includes(id))shape=<><Box at={[0,.07,0]} size={[.95,.1,.85]} mat={id==='photo'?'dark':'paper'}/><Box at={[0,.13,0]} size={[.84,.02,.72]} mat={id==='diary'?'cloth':id==='photo'?'glass':'paper'}/></>;
 else if(['door','secretDoor','hiddenEntrance','passage','corridor','undergroundEntrance'].includes(id)){
  const hinge=prop.wallMount?.hinge==='right'?1:-1,swing=prop.wallMount?.swing==='out'?-1:1,angle=(prop.wallMount?.maxAngle??90)*Math.PI/180,frameDepth=Math.max(.12,wallDepth/(prop.bounds.depth||.18)),frameMat=id==='secretDoor'?'dark':'wood';
  shape=<><Box at={[-.46,.5,0]} size={[.08,1,frameDepth]} mat={frameMat}/><Box at={[.46,.5,0]} size={[.08,1,frameDepth]} mat={frameMat}/><Box at={[0,.96,0]} size={[1,.08,frameDepth]} mat={frameMat}/>{['door','secretDoor','hiddenEntrance'].includes(id)&&<group position={[hinge*.42,0,0]} rotation={[0,hinge*swing*opening*angle,0]}><Box at={[-hinge*.42,.47,0]} size={[.84,.9,Math.max(.06,Math.min(.75,.08/(prop.bounds.depth||.18)))]} mat={id==='secretDoor'?'dark':'woodLight'}/><Cylinder at={[-hinge*.72,.48,.08]} radius={.035} height={.09} rotation={[Math.PI/2,0,0]} mat="gold"/></group>}</>;
 }
 else if(id==='window')shape=<><Box at={[0,.5,0]} size={[1,1,.1]} mat="glass"/><Box at={[0,.5,0]} size={[.08,1,.15]} mat="wood"/><Box at={[0,.5,0]} size={[1,.08,.15]} mat="wood"/></>;
 else if(['wall','partition'].includes(id))shape=<Box at={[0,.5,0]} size={[1,1,1]} mat="dark"/>;
 else if(id==='bed'||id==='sofa')shape=<><Box at={[0,.25,0]} size={[1,.35,1]} mat="wood"/><Box at={[0,.52,0]} size={[.94,.28,.9]} mat="cloth"/><Box at={[0,.66,-.42]} size={[1,.55,.16]} mat="wood"/></>;
 else if(['lamp','chandelier'].includes(id))shape=<><Cylinder at={[0,.08,0]} radius={.3} height={.12} mat="dark"/><Cylinder at={[0,.43,0]} radius={.045} height={.7} mat="metal"/><Cylinder at={[0,.78,0]} radius={.34} height={.28} mat="gold"/></>;
 else if(id==='painting'||id==='mirror')shape=<group position={[-.5,0,0]} rotation={[0,-opening*1.15,0]}><group position={[.5,0,0]}><Box at={[0,.5,0]} size={[1,1,.12]} mat="wood"/><Box at={[0,.5,.07]} size={[.85,.82,.025]} mat={id==='mirror'?'glass':'cloth'}/></group></group>;
 else if(id==='rug'||id==='pressurePlate')shape=<Box at={[0,.025,0]} size={[1,.05,1]} mat={id==='rug'?'cloth':'metal'}/>;
 else if(id==='button'||id==='rotary')shape=<><Box at={[0,.15,0]} size={[.8,.3,.8]} mat="dark"/><Cylinder at={[0,.36,0]} radius={.28} height={.18} mat="gold"/></>;
 else if(id==='lever')shape=<><Box at={[0,.1,0]} size={[.8,.2,.8]} mat="metal"/><Cylinder at={[0,.5,0]} radius={.08} height={.8} mat="gold" rotation={[0,0,.3]}/></>;
 else if(id==='plant')shape=<><Cylinder at={[0,.2,0]} radius={.25} height={.4} mat="wood"/><Cylinder at={[0,.68,0]} radius={.28} height={.65} mat="green"/></>;
 else shape=<><Box at={[0,.4,0]} size={[.8,.8,.8]} mat={prop.type==='机关'?'metal':prop.type==='装饰'?'cloth':'wood'}/><Cylinder at={[0,.86,0]} radius={.2} height={.18} mat="gold"/></>;
 return <group scale={[prop.bounds.width,prop.bounds.height,prop.bounds.depth]}>{shape}{selected&&<mesh geometry={boxGeometry} scale={[1.04,1.04,1.04]} position={[0,.5,0]} renderOrder={100} raycast={()=>{}}><meshBasicMaterial color="#ffe3a3" wireframe transparent opacity={.9} depthTest={false}/></mesh>}{xray&&prop.hidden&&<mesh geometry={boxGeometry} scale={[1.1,1.1,1.1]} position={[0,.5,0]} renderOrder={99} raycast={()=>{}}><meshBasicMaterial color="#aa84c8" wireframe transparent opacity={.8} depthTest={false}/></mesh>}</group>;
}

class ModelBoundary extends Component<{children:ReactNode;fallback:ReactNode;onError?:(error:Error)=>void},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return{failed:true}}componentDidCatch(error:Error){this.props.onError?.(error)}render(){return this.state.failed?this.props.fallback:this.props.children}}
function GlbModel({url,prop,shellOpacity=1}:{url:string;prop:Prop;shellOpacity?:number}){
 const gltf=useGLTF(url);const {object,scale,position}=useMemo(()=>{const object=gltf.scene.clone(true),box=new Box3().setFromObject(object),size=box.getSize(new ThreeVector3()),center=box.getCenter(new ThreeVector3()),fit=modelFit({x:size.x,y:size.y,z:size.z},{width:1,height:1,depth:1});if(shellOpacity<1)object.traverse(node=>{if(node instanceof Mesh){const clone=(material:MeshStandardMaterial)=>{const next=material.clone();next.transparent=true;next.opacity=shellOpacity;next.depthWrite=false;return next};node.material=Array.isArray(node.material)?node.material.map(clone):clone(node.material);node.raycast=()=>{}}});return{object,scale:[fit.x,fit.y,fit.z] as [number,number,number],position:[-center.x*fit.x,-box.min.y*fit.y,-center.z*fit.z] as [number,number,number]}},[gltf.scene,shellOpacity]);
 return <group scale={[prop.bounds.width,prop.bounds.height,prop.bounds.depth]}><primitive object={object} scale={scale} position={position} dispose={null}/></group>;
}
export function AssetModel({asset,prop,selected,opened,openAmount,xray,shellOpacity,wallDepth,onError}:{asset?:Asset;prop:Prop;selected?:boolean;opened?:boolean;openAmount?:number;xray?:boolean;shellOpacity?:number;wallDepth?:number;onError?:(error:Error)=>void}){
 if (asset?.geometry) {
  const {shape, color, material} = asset.geometry;
  const {width, height, depth} = prop.bounds;
  return <mesh position={[0,height/2,0]} scale={[width,height,depth]} castShadow receiveShadow>
   {shape === "sphere" ? <sphereGeometry args={[.5,32,24]}/> :
    shape === "cylinder" ? <cylinderGeometry args={[.5,.5,1,32]}/> : <boxGeometry/>}
   <meshStandardMaterial color={color} metalness={material === "metal" ? .75 : 0}
    roughness={material === "wood" ? .88 : .35} emissive={selected ? "#403026" : "#000000"}
    transparent={shellOpacity !== undefined && shellOpacity < 1} opacity={shellOpacity ?? 1}/>
  </mesh>;
 }
 const fallback=<ProceduralModel prop={prop} selected={selected} opened={opened} openAmount={openAmount} xray={xray} shellOpacity={shellOpacity} wallDepth={wallDepth}/>;
 return asset?.modelUrl?<ModelBoundary fallback={fallback} onError={onError}><Suspense fallback={fallback}><GlbModel url={asset.modelUrl} prop={prop} shellOpacity={shellOpacity}/></Suspense></ModelBoundary>:fallback;
}


