import bpy as b,math,os
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES'
s.cycles.samples=18
s.cycles.max_bounces=4
s.cycles.use_denoising=False
s.render.film_transparent=True
s.render.resolution_percentage=100
s.world=b.data.worlds.new('Studio')
s.world.use_nodes=True
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.32,.35,.41,1)
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
def mat(hex,metal=0,r=.35):
 m=b.data.materials.new(hex);m.use_nodes=True
 p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=tuple((int(hex[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=r;return m
black=mat('17191d',.25);dark=mat('303238',.24);gray=mat('63676e',.23);silver=mat('bfc4c9',.86,.27);pearl=mat('e1e4e2',.18);lime=mat('b4ff00');white=mat('ffffff');glass=mat('111323',.65,.11);rim=mat('454755',.88,.16);blue=mat('435881',.7,.19);red=mat('f05924',.18);chrome=mat('e2e2ef',.96,.18)
lime.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value=(.36,.9,0,1)
lime.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=.32
def look(o,t):o.rotation_euler=(Vector(t)-o.location).to_track_quat('-Z','Y').to_euler()
def light(x,y,z,w,e,c=(1,1,1)):
 b.ops.object.light_add(type='AREA',location=(x,y,z));o=b.context.object;o.data.shape='DISK';o.data.size=w;o.data.energy=e;o.data.color=c;look(o,(0,0,0))
light(-4,-3,8,6,740);light(2,5,3,4,840,(.82,.9,1));light(6,-3,2,5,340);light(-5,3,1,2,330)
b.ops.object.camera_add(location=(-4,-8,9));cam=b.context.object;s.camera=cam;cam.data.type='ORTHO'
def base():
 global root
 b.ops.object.empty_add();root=b.context.object
def finish(o,m,bv=0):
 o.data.materials.append(m);o.parent=root
 if bv:
  v=o.modifiers.new('edge','BEVEL');v.width=bv;v.segments=6;v.harden_normals=True
  o.modifiers.new('normal','WEIGHTED_NORMAL')
 return o
def box(x,y,z,w,d,h,m,bv=0):
 b.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=b.context.object;o.dimensions=(w,d,h);b.ops.object.transform_apply(location=False,rotation=False,scale=True)
 return finish(o,m,bv)
def cyl(x,y,z,r,h,m,bv=0):
 b.ops.mesh.primitive_cylinder_add(vertices=80,radius=r,depth=h,location=(x,y,z));return finish(b.context.object,m,bv)
def ball(x,y,z,w,d,h,m):
 b.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=40,location=(x,y,z));o=b.context.object;o.scale=(w,d,h);b.ops.object.shade_smooth();return finish(o,m)
def label(x,y,z,st,sz,m):
 b.ops.object.text_add(location=(x,y,z));o=b.context.object;o.data.body=st;o.data.align_x=o.data.align_y='CENTER';o.data.size=sz;return finish(o,m)
def render(name,sc,campos,w,h,t=(0,0,.15)):
 cam.location=campos;look(cam,t);cam.data.ortho_scale=sc
 s.render.resolution_x=w;s.render.resolution_y=h;s.render.filepath=os.path.abspath('art/'+name+'.png')
 b.ops.render.render(write_still=True)
 for o in list(s.objects):
  if o.type not in ['LIGHT','CAMERA']:b.data.objects.remove(o,do_unlink=True)
base()
# 65% mechanical keyboard
pitch=.38
box(-.78,.2,.045,5.99,2.22,.35,silver,.155)
box(-.78,.2,.17,5.89,2.12,.20,black,.092)
box(-.78,.2,.28,5.74,1.97,.055,dark,.025)
for r,row in enumerate(['esc 1 2 3 4 5 6 7 8 9 0 - = del','tab Q W E R T Y U I O P [ ] /','caps A S D F G H J K L : " enter','shift Z X C V B N M , . ? shift ^','ctrl opt alt _ alt fn < v >']):
 widths=[[1]*13+[2],[1.5]+[1]*12+[1.5],[1.75]+[1]*11+[2.25],[2.25]+[1]*10+[1.75,1],[1.25]*3+[6.25]+[1]*5][r]
 x=-.78-7.5*pitch
 for i,(st,k) in enumerate(zip(row.split(),widths)):
  u=x+k*pitch/2;y=.2+(2-r)*pitch;x+=k*pitch
  m=lime if st in ['esc','enter'] else dark if len(st)>1 or (r==4 and st!='_') or (r==3 and st=='^') else pearl
  cap=box(u,y,.411,k*pitch-.021,.356,.23,m,.046)
  for v in cap.data.vertices:
   if v.co.z>0:v.co.x*=1-.043/k;v.co.y*=.88
  label(u,y,.529,'' if st=='_' else st,.107 if len(st)>1 else .143,white if m==dark else black)
# matching mouse
x=3.22
ob=ball(x,.03,.26,.661,1.047,.478,pearl)
for v in ob.data.vertices:
 if v.co.z<-.65:v.co.z=-.65
 v.co.x*=1-.12*v.co.y
for k in range(21):
 y=.13+k*.044
 z=.26+.478*math.sqrt(1-((y-.03)/1.047)**2)
 box(x,y,z,.018,.06,.008,dark)
ball(x,.43,.697,.089,.25,.044,black);ball(x,.43,.74,.061,.152,.055,lime)
label(x,-.42,.697,'U',.12,black).rotation_euler[0]=.23
root.rotation_euler[2]=.12
render('desk',8.95,(-4,-8,9),1520,1120,(0,0,.24))
base()
# metal phone
box(0,0,.02,2.78,5.67,.37,silver,.184)
box(0,0,.15,2.705,5.6,.16,pearl,.079)
box(0,1.59,.23,2.53,2.1,.215,silver,.107)
for x,y in [(-.66,2.04),(-.66,1.13),(.17,1.59)]:
 for r,z,m in [(.442,.355,chrome),(.412,.4,black),(.35,.44,rim),(.32,.46,glass),(.177,.475,black),(.119,.49,glass),(.07,.50,blue)]:
  cyl(x,y,z,r,.068,m,.023)
 ball(x-.064,y+.06,.538,.026,.026,.007,pearl)
cyl(.9,2.15,.345,.153,.101,white,.03);cyl(.9,1.069,.345,.127,.1,dark,.02)
for y in [.83,.12]:box(-1.4,y,0,.063,.56,.117,chrome,.029)
label(0,-1.9,.233,'A E R O',.155,gray)
root.rotation_euler[2]=-.26
render('phone',8,(-4.5,-5,10),1040,810)
base()
# portable speaker
box(0,0,0,4.9,2.63,1.65,red,.55)
box(0,0,.584,4.79,2.55,.685,black,.331)
box(0,0,.74,4.58,2.36,.46,dark,.229)
b.ops.mesh.primitive_cylinder_add(vertices=12,radius=.042,depth=.008,location=(0,0,0))
o=finish(b.context.object,black)
for j in range(19):
 for i in range(38):
  x=(i-18.5)*.108+j%2*.054;y=(j-9)*.103
  a=o.copy();s.collection.objects.link(a);a.location=(x,y,.97)
box(0,0,.99,.78,.34,.065,red,.032);label(0,0,1.025,'PULSE',.162,white)
for i,txt in enumerate(['−','II','+']):
 cyl(.59*(i-1),-1.315,0,.187,.075,black,.02).rotation_euler[0]=math.pi/2
 label(.59*(i-1),-1.36,0,txt,.22,white).rotation_euler[0]=math.pi/2
render('speaker',7.35,(4,-7,7),990,770)
