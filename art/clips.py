from pathlib import Path
# Render a short turntable pass using the product scene.
source=Path('art/products.py').read_text().replace('samples=18','samples=5')
source=source[:source.index(' s.render.resolution_x=')]+'''
 s.render.resolution_x=s.render.resolution_y=640
 cam.data.ortho_scale=sc*1.025
 rz=root.rotation_euler.z
 for frame in range(42):
  u=.5-.5*math.cos(frame*math.pi/41)
  root.rotation_euler.z=rz+(u-.5)*1.25
  root.rotation_euler.x=.19*math.sin(u*3.14)
  s.render.filepath=f'/tmp/unloqframes/{name}{frame:03d}.png'
  b.ops.render.render(write_still=True)
'''+source[source.index(' for o in list(s.objects)'):]
exec(source)
