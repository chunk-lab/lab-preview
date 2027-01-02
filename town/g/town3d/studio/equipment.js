// Song-level equipment, with optional step changes at choreography times.
export const equipmentNames={hand:'ハンドマイク',headset:'イヤモニ＋ヘッドセット',none:'マイクなし'};
export function equipmentAt(c,t){
  const mode=c.equipmentKeys?.findLast(k=>k.at<=t+.000001)?.mode??c.equipment;
  return Object.hasOwn(equipmentNames,mode)?mode:'hand';
}
export function takeStride(version){return version===3?86:version===2?85:80;}
export function equipmentCode(mode){return mode==='headset'?1:mode==='none'?2:0;}
export function equipmentMode(code){return code===1?'headset':code===2?'none':'hand';}
// Mounted on the animated head, in model-local units; scaled from the head bone.
export function headset(T,head){
  const group=new T.Group();group.name='LiveHeadset';head.add(group);
  const dark=new T.MeshStandardMaterial({color:0x33303a,roughness:.55});
  const silver=new T.MeshStandardMaterial({color:0xddd1df,metalness:.35,roughness:.4});
  const capsule=(a,b,r,mat)=>{
    const v=new T.Vector3(...a),w=new T.Vector3(...b),d=w.clone().sub(v);
    const m=new T.Mesh(new T.CylinderGeometry(r,r,d.length(),8),mat);
    m.position.copy(v.add(w).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());group.add(m);
  };
  const bud=(x,y,z,r,mat)=>{const m=new T.Mesh(new T.SphereGeometry(r,10,8),mat);m.position.set(x,y,z);group.add(m);return m;};
  // Mixamo head coordinates: Y up, Z forward. Scale to the head's bind length.
  const tip=head.children.find(b=>/HeadTop/i.test(b.name));
  const h=tip?.position.length()||.16;
  group.scale.setScalar(h/.16);
  for(const sign of [-1,1]){bud(sign*.066,.054,.005,.013,silver);bud(sign*.071,.054,.008,.009,dark);}
  capsule([-.068,.05,.005],[-.071,.008,.044],.0035,dark);
  capsule([-.071,.008,.044],[-.025,-.006,.083],.0035,dark);
  bud(-.025,-.006,.083,.006,dark);
  group.visible=false;return group;
}
