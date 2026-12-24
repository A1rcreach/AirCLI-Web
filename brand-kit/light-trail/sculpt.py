"""AirCreach · paired optical rails, in the reference camera's pixel coordinates.
Each pair of edge splines defines the chord of a *solid*, with a cambered
underside, an offset arris and a fine rounded shoulder. Depth is in metres.
"""
from math import sin, cos, pi, tau, exp, sqrt, copysign
from mathutils import Vector
import bpy, bmesh
import motion

def point(x,y,z):
    return Vector(((x-836)*.01,(327-y)*.01,z))

# Rows give two handles and the endpoint, left to right in each pair.
CROWN=[
 [(450,375),(493,400,551,379,654,316),(673,295,692,264,707,242),
  (758,166,805,74.5,839,74.5),(874,74.5,916,134,954,195),
  (987,248,1014,296,1042,338),(1084,403,1146,441,1223,442)],
 [(450,375),(472,403,580,447,651,406),(693,381,713,323,741,278),
  (782,212,803,167,839,167),(868,167,891,199,913,248),
  (929,283,948,319,963,339),(1020,415,1099,445,1223,442)]]
# Sightline through a diving figure-eight. Rear bridge sits below the star.
HALO=[
 [(448,367),(447,386,478,406,534,384),(568,371,612,339,654,317),
  (714,288,788,273,838,271),(866,259,889,252,913,247),
  (939,239,925,201,954,195),(1023,178,1113,153,1180,153),
  (1218,154,1240,163,1240,184),(1241,218,1174,287,1042,338),
  (1005,353,959,385,916,369),(869,349,828,314,782,302),
  (755,296,733,299,704,303),(646,316,565,368,491,353),
  (456,346,447,367,448,367)],
 [(513,314),(504,337,521,348,544,348),(571,348,615,333,653,316),
  (721,283,789,268,838,256),(862,249,885,244,909,240),
  (927,235,925,202,954,196.5),(1018,179,1081,161,1126,164),
  (1166,166,1184,180,1180,199),(1174,230,1111,303,1041,336.7),
  (1006,351,994,358,962,338),(930,314,875,279,807,258),
  (769,246,734,242,707,242),(632,241,571,254,518,286),
  (491,302,460,325,513,314)]]
# Replace the two return legs with C1-consistent paths. A low loop opens
# through the broad side of the glass, then rolls away from the viewer.
HALO[0][-3:]=[(759,263,738,257,701,254),(664,246,628,251,601,258),(554,268,523,285,513,314)]
HALO[1][-3:]=[(769,246,734,242,707,242),(632,241,571,254,518,286),(477,311,449,340,448,367)]
# The edge exchange is corrected below. A separate, tapered upper lip comes
# forward over the ascending path, extends through the right eye and vanishes.
LIP=[
 [(642,410),(674,341,747,273,806,258),(817,255,828,252,838,250),
  (882,240,920,232,972,227),(1052,220,1111,228,1148,250)],
 [(642,410),(705,374,743,329,782,302),(807,285,823,278,838,271),
  (885,250,934,243,984,237),(1042,230,1103,227,1148,250)]]
# Centre depth, differential roll, phase and motion weights at design knots.
AC=[(-.10,0,.025,.10),(.12,-.19,.17,.67),(.20,-.19,.27,.56),(.21,.51,.38,.095),
    (.02,.20,.55,.49),(-.12,-.34,.73,.72),(-.10,0,.94,.08)]
HC=[(.37,.22,.095,.85),(.86,.21,.16,.79),(.91,.073,.31,.33),
    (.33,.14,.50,.03),(-.96,.14,.56,.23),(-1.08,.024,.61,.38),
    (-.64,.36,.66,.86),(-.32,.10,.70,1.),(-.98,-.078,.78,.49),
    (-1.34,-.19,.83,.45),(-1.39,-.10,.89,.28),(-1.21,.21,.94,.57),
    (-.73,.15,1.013,.78),(.37,-.22,1.095,.85)]
LC=[(1.33,0,.25,.06),(1.38,-.12,.46,.07),(1.40,-.12,.50,0.),
    (1.29,.07,.61,.31),(1.03,0,.68,.24)]

# A recessed trailing facet, offset behind the contour of the lower junction.
FOLD=[
 [(866,340),(916,356,953,343,986,363),(1045,395,1084,436,1184,441)],
 [(866,340),(910,374,951,394,982,407),(1045,435,1082,442,1184,441)]]
FC=[(-1.88,0,.59,.08),(-1.92,-.09,.79,.47),(-1.8,0,.93,.07)]

def bez(path,i,t):
    a,b=path[i][-2:],path[i+1]
    m=1-t
    return tuple(a[j]*m**3+3*b[j]*m*m*t+3*b[j+2]*m*t*t+b[j+4]*t**3 for j in (0,1))

def sample(knots,i,t,loop):
    # Cubic Hermite with a mirrored roll on the seam of the half-twist.
    def knot(j):
        if j<0 or j>=len(knots):
            if not loop:return knots[max(0,min(len(knots)-1,j))]
            z,r,q,w=knots[-2 if j<0 else 1]
            return z,-r,q+(-1 if j<0 else 1),w
        return knots[j]
    return tuple(b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*b-a+d-3*c)))
                 for a,b,c,d in zip(*(knot(k) for k in (i-1,i,i+1,i+2))))

def mesh(col,name,verts,faces,mat):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    obj=bpy.data.objects.new(name,data)
    col.objects.link(obj)
    data.materials.append(mat)
    for f in data.polygons:f.use_smooth=True
    return obj

def loft(col,name,rails,knots,mat,kind,steps=60,around=48):
    loop=kind=='orbit'
    rings=[]
    for i in range(len(knots)-1):
        for j in range(steps):
            t=j/steps
            z,roll,phase,weight=sample(knots,i,t,loop)
            a=point(*bez(rails[0],i,t),z+roll)
            b=point(*bez(rails[1],i,t),z-roll)
            rings.append(((a+b)*.5,(b-a)*.5,phase,weight))
    if not loop:
        z,r,q,w=knots[-1]
        rings.append((point(*rails[0][-1][-2:],z),Vector(),q,w))
    length=[0.]
    for a,b in zip(rings,rings[1:]):
        length.append(length[-1]+(b[0]-a[0]).length)
    total=length[-1]+((rings[0][0]-rings[-1][0]).length if loop else 0)
    pts,faces,fields=[],[],[]
    m=len(rings)
    for i,(center,chord,phase,weight) in enumerate(rings):
        s=length[i]/total
        forward=(rings[(i+1)%m if loop else min(i+1,m-1)][0]-rings[i-1 if loop else max(0,i-1)][0]).normalized()
        # Keep the exchanged shoulders clear as the narrow inside of
        # the half-turn moves through its largest negative roll.
        if loop:
            weight*=1-.66*exp(-(sin(pi*s)/.134)**2)
        data=(tuple(center),tuple(forward),s,phase,weight)
        if not loop and i in (0,m-1):
            continue
        # The two rails constrain the section roll directly. The previous
        # normal is parallel transported and then aligned with their chord.
        target=forward.cross(chord).normalized()
        if i>int(not loop):
            carried=last.rotation_difference(forward)@normal
            normal=carried.rotation_difference(target)@carried
        else:normal=target
        last=forward
        h=chord.length
        thick=min(.027 if kind=='A' else .009 if kind=='lip' else .019,h*.15)
        k=.26*sin((3 if loop else 4)*pi*s-.6)
        density=(.130+.075*cos(6*pi*s)) if not loop else .165*cos(pi*s)
        for j in range(around):
            v=cos(tau*j/around)
            f=sin(tau*j/around)
            # Rounded micron edge, asymmetric double lens and a traveling ridge.
            flank=copysign(abs(f)**.48,f)
            belly=(1-v*v)
            ridge=1-abs(v-k)
            crown=h*belly*(density*ridge+.036*sin((5 if loop else 6)*pi*s+.72))
            if kind=='A':
                # A second oblique bevel plane runs into the crown from the left.
                q=1.28*sin(4*pi*(s-.50))
                crown+=h*.145*belly*(.35-abs(q*.7+v*.55))
            offset=crown+thick*flank*(.89+.22*belly+.16*v*cos(pi*s)+.44*ridge)
            pts.append(tuple(center+chord*v+normal*offset))
            fields.append(data)
    n=m if loop else m-2
    for i in range(n if loop else n-1):
        a=i*around
        b=(i+1)%n*around
        r=around//2 if not b else 0
        for j in range(around):
            faces.append((a+j,a+(j+1)%around,b+(j+1+r)%around,b+(j+r)%around))
    if not loop:
        for i,b in [(0,0),(-1,(n-1)*around)]:
            c,_,q,w=rings[i]
            tip=len(pts)
            pts.append(tuple(c))
            fields.append((tuple(c),fields[i][1],float(i!=0),q,w))
            for j in range(around):
                face=(tip,b+j,b+(j+1)%around)
                faces.append(face if i else face[::-1])
    obj=mesh(col,name,pts,faces,mat)
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    if bm.calc_volume(signed=True)<0:bmesh.ops.reverse_faces(bm,faces=list(bm.faces))
    assert all(e.is_manifold for e in bm.edges)
    bm.to_mesh(obj.data);bm.free()
    for j,label in enumerate(('center','tangent','flow','phase','weight')):
        layer=obj.data.attributes.new(label,'FLOAT_VECTOR' if j<2 else 'FLOAT','POINT')
        if j<2:layer.data.foreach_set('vector',[x for f in fields for x in f[j]])
        else:layer.data.foreach_set('value',[f[j] for f in fields])
    motion.attach(obj,'A' if kind=='A' else 'orbit')
    return obj

def build(col,mat):
    return [loft(col,'01  /  A   ·   Ascending crest',CROWN,AC,mat,'A',75),
            loft(col,'02  /  Flight   ·   Half-turn',HALO,HC,mat,'orbit',52),
            loft(col,'03  /  Reach   ·   Leading edge',LIP,LC,mat,'lip',52,32),
            loft(col,'04  /  Reach   ·   Return facet',FOLD,FC,mat,'lip',56,32)]

