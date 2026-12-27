# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""The surfaces of the game: ice, clothes, equipment, skin, glass, nets, crowd. The game's C++ sets their parameters by name.

Every material is a few parameters going into one block of shader code. The code is the browser game's, moved over.
"""
import unreal

ROOT = "/Game/FullStrength"
LIB, MAT = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary


def one_of(enum, name):
    """A value of an engine enum, however this version of Unreal spells it in Python."""
    want = name.replace("_", "").upper()
    for n in dir(enum):
        if n.replace("_", "").upper() == want:
            return getattr(enum, n)
    raise AttributeError(f"{enum} has no {name}")


class Look:
    """A material while it is being made."""

    def __init__(self, name, blend="BLEND_OPAQUE", model="MSM_DEFAULT_LIT", two_sided=False, uses=(), **more):
        path = f"{ROOT}/Materials/{name}"
        self.m = unreal.load_asset(path) if LIB.does_asset_exist(path) else None
        if self.m:
            MAT.delete_all_material_expressions(self.m)          # made again in place, so nothing that wears it comes loose
        else:
            self.m = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, f"{ROOT}/Materials", unreal.Material, unreal.MaterialFactoryNew())
        self.name, self.row, self.uses = name, 0, uses
        for k, v in dict(blend_mode=one_of(unreal.BlendMode, blend), shading_model=one_of(unreal.MaterialShadingModel, model), two_sided=two_sided, **more).items():
            self.m.set_editor_property(k, v)

    def node(self, cls, **props):
        self.row += 1
        e = MAT.create_material_expression(self.m, cls, -900, self.row * 160)
        for k, v in props.items():
            e.set_editor_property(k, v)
        return e

    def number(self, name, value):
        return self.node(unreal.MaterialExpressionScalarParameter, parameter_name=name, default_value=value)

    def vector(self, name, value):
        return self.node(unreal.MaterialExpressionVectorParameter, parameter_name=name, default_value=unreal.LinearColor(*value)), "RGBA"

    def picture(self, name, texture):
        t = unreal.load_asset(f"{ROOT}/Textures/{texture}")
        kind, S = t.get_editor_property("compression_settings"), unreal.MaterialSamplerType
        sort = "SAMPLERTYPE_COLOR" if t.get_editor_property("srgb") else "SAMPLERTYPE_LINEAR_COLOR"
        if kind == one_of(unreal.TextureCompressionSettings, "TC_NORMALMAP"):
            sort = "SAMPLERTYPE_NORMAL"
        elif kind == one_of(unreal.TextureCompressionSettings, "TC_MASKS"):
            sort = "SAMPLERTYPE_MASKS"
        return self.node(unreal.MaterialExpressionTextureObjectParameter, parameter_name=name, texture=t, sampler_type=one_of(S, sort))

    def uv(self, channel=0):
        return self.node(unreal.MaterialExpressionTextureCoordinate, coordinate_index=channel)

    def world(self):
        return self.node(unreal.MaterialExpressionWorldPosition, world_position_shader_offset=one_of(unreal.WorldPositionIncludedOffsets, "WPT_EXCLUDE_ALL_SHADER_OFFSETS"))

    def code(self, text, size, more=(), **inputs):
        """A block of shader code. size: how many numbers it returns; more: (name, size) of what else it writes; inputs: nodes, or (node, pin)."""
        T, sizes = unreal.CustomMaterialOutputType, {1: "CMOT_FLOAT1", 2: "CMOT_FLOAT2", 3: "CMOT_FLOAT3", 4: "CMOT_FLOAT4"}
        ins, outs = [], []
        for n in inputs:
            i = unreal.CustomInput()
            i.set_editor_property("input_name", n)
            ins.append(i)
        for n, k in more:
            o = unreal.CustomOutput()
            o.set_editor_property("output_name", n)
            o.set_editor_property("output_type", one_of(T, sizes[k]))
            outs.append(o)
        e = self.node(unreal.MaterialExpressionCustom, code=text.strip(), description=self.name, output_type=one_of(T, sizes[size]), inputs=ins, additional_outputs=outs)
        for n, a in inputs.items():
            a, pin = a if isinstance(a, tuple) else (a, "")
            if not MAT.connect_material_expressions(a, pin, e, n):
                unreal.log_error(f"Full Strength: {self.name}: input {n} did not connect")
        return e

    def across(self, node, pin=""):
        """Work it out at the corners and let the triangle blend it."""
        e = self.node(unreal.MaterialExpressionVertexInterpolator)
        if not MAT.connect_material_expressions(node, pin, e, ""):
            unreal.log_error(f"Full Strength: {self.name}: {pin} did not connect")
        return e

    def to(self, prop, node, pin=""):
        if not MAT.connect_material_property(node, pin, one_of(unreal.MaterialProperty, prop)):
            unreal.log_error(f"Full Strength: {self.name}: {prop} did not connect")
        return self

    def done(self):
        for u in self.uses:
            MAT.set_material_usage(self.m, one_of(unreal.MaterialUsage, f"MATUSAGE_{u}"))
        MAT.layout_material_expressions(self.m)
        MAT.recompile_material(self.m)
        LIB.save_loaded_asset(self.m)
        return self.m


PEOPLE = ("SKELETAL_MESH", "MORPH_TARGETS")
HALL = ("NANITE",)

# ---- ice -----------------------------------------------------------------------------------------------------------
ICE = """
struct FRink {
  float w1(float d, float px) { return 1. - smoothstep(-px, px, d); }                // inside a shape, one pixel soft
  float bar(float x, float a, float px) { return w1(abs(x) - a, px); }
  void ink(inout float4 c, float m, float3 k) { c = lerp(c, float4(k, 1.), m); }
  float4 paint(float2 p, float px) {                                                 // the lines at p, metres
    float2 a = abs(p); float3 RED = float3(.62, .018, .045), BLUE = float3(.012, .085, .46); float4 c = 0.;
    float2 g = float2(27.13 - a.x, a.y); float cr = max(length(g) - 1.83, max(g.y - 1.22, -g.x));
    ink(c, w1(cr, px)*.80, float3(.20, .52, .80)); ink(c, w1(abs(cr + .025) - .0254, px)*step(-.03, g.x), RED);      // crease
    ink(c, bar(a.x - 27.13, .0254, px), RED);                                                                          // goal lines
    float t = saturate((a.x - 27.13)/3.35); ink(c, w1(abs(a.y - lerp(3.35, 4.27, t)) - .0254, px)*step(27.13, a.x), RED); // the goalie's corner lines
    ink(c, bar(a.x - 7.7725, .1524, px), BLUE); ink(c, bar(a.x, .1524, px), RED);
    ink(c, bar(a.x, .028, px)*bar(frac(p.y/.61) - .5, .30, px/.61), float3(.92, .92, .92));
    float r = length(p); ink(c, w1(abs(r - 4.57) - .0254, px), BLUE); ink(c, w1(r - .1524, px), BLUE);
    r = length(p - float2(0., 12.95)); ink(c, w1(abs(r - 3.05) - .0254, px), RED);                                     // the officials' half circle
    float2 q = a - float2(21.03, 6.71), b = abs(q); r = length(q); ink(c, w1(abs(r - 4.57) - .0254, px), RED);
    ink(c, w1(max(abs(r - .28) - .025, -1.), px), RED); ink(c, w1(max(r - .255, b.x - .18), px), RED);
    ink(c, w1(max(abs(b.x - .85) - .0254, abs(b.y - 4.90) - .305), px), RED);
    ink(c, w1(min(max(abs(b.y - .2286) - .0254, abs(b.x - 1.22) - .61), max(abs(b.x - .61) - .0254, abs(b.y - .686) - .457)), px), RED);
    q = a - float2(6.10, 6.71); r = length(q); ink(c, w1(abs(r - .28) - .025, px), RED); ink(c, w1(max(r - .255, abs(q.x) - .18), px), RED);
    return c;
  }
};
FRink rink;
float2 p = P.xy*.01, deep = p - Way.xy/max(Way.z, .12)*.016;                       // the paint lies under the surface
float2 fw = abs(DDX(p)) + abs(DDY(p)); float px = max(.0012, max(fw.x, fw.y)*.62);
float w, h; Marks.GetDimensions(w, h); float2 mu = p/Span.xy + .5, mk = Texture2DSampleBias(Marks, MarksSampler, mu, -.6).rg;
mk *= 1. + float2(1.5, .4)*smoothstep(.008, .026, px);                               // thin lines would drown in the distance
float2 gr = Texture2DSample(Grain, GrainSampler, p/2.7).rg, g2 = Texture2DSample(Grain, GrainSampler, p.yx/9.1 + .37).rg;
float near = smoothstep(.030, .004, px), close = smoothstep(.016, .004, px);
float cut = saturate(mk.r*1.35 + gr.r*.30*near + g2.r*.16*smoothstep(.09, .02, px)), snow = saturate(mk.g + gr.g*.6*near);
float2 e = .7/float2(w, h); float rx = mk.r - Texture2DSample(Marks, MarksSampler, mu + float2(e.x, 0.)).r, ry = mk.r - Texture2DSample(Marks, MarksSampler, mu + float2(0., e.y)).r;
float4 art = Texture2DSample(Art, ArtSampler, deep/float2(64., 32.) + .5), ink = rink.paint(deep, px*1.15);
ink.a *= 1. - Plain; art = lerp(art, float4(.80, .83, .86, 0.), Plain);                // in the studio nothing is painted on it
float3 base = lerp(art.rgb, ink.rgb*float3(.93, .97, 1.), ink.a*.93); float inked = max(ink.a, art.a);
float2 worn = Texture2DSampleLevel(Marks, MarksSampler, mu, 5.).rg; float keep = inked*smoothstep(.22, .62, max(worn.r*1.35, worn.g));
cut *= 1. - .58*keep; snow *= 1. - .52*keep;                                         // however chewed up the top gets, the paint shows
base = lerp(base, float3(.955, .975, .990), cut*.80); base *= 1. - saturate((rx - ry)*close)*.62; base = lerp(base, float3(.965, .980, .992), snow*.90);
float2 fine = (float2(gr.r, g2.r) - .12)*.05*near;
Normal = normalize(float3(float2(rx, ry)*close*.75 + fine, 1.));
Rough = clamp(.095 + .30*cut + .52*snow + .30*g2.g + .06*(1. - near), .08, .85);
Shine = lerp(.30, .16, snow);
return base;
"""

# ---- clothes and equipment -------------------------------------------------------------------------------------------
NUMBERS = """
float4 m = Texture2DSample(NumberMap, NumberMapSampler, U)*Numbered;                 // where on the number each bit of cloth is
float2 e = clamp(m.rg/max(m.b, .01), .012, .988), at = float2(Cell.x + e.x*Cell.z, Cell.y + (1. - e.y)*Cell.w);
float4 ink = Texture2DSampleGrad(Numbers, NumbersSampler, at, clamp(DDX(at), -.004, .004), clamp(DDY(at), -.004, .004));
"""
JERSEY = NUMBERS + """
float3 c = Texture2DSample(Color, ColorSampler, U).rgb; float3 orm = Texture2DSample(ORM, ORMSampler, U).rgb;
c = lerp(c, EdgeColor.rgb, ink.g*m.b); c = lerp(c, NumberColor.rgb, ink.r*m.b);
float3 n = UnpackNormalMap(Texture2DSample(Normal, NormalSampler, U)).xyz;
float2 kn = U*3100., kw = abs(DDX(kn)) + abs(DDY(kn)); float kf = 1. - smoothstep(.5, 1.9, max(kw.x, kw.y));      // the knit, up close
n.xy += kf*.17*float2(sin(kn.x)*(.6 + .4*cos(kn.y*.5)), sin(kn.y)*(.6 + .4*cos(kn.x*.5)));
Bump = normalize(n); Rough = clamp(orm.g, .55, .95); Shade = orm.r;
Fuzz = lerp(dot(c, .333).xxx, c, .85)*.55 + .03;
return c*(Side < 0. ? .30 : 1.);                                                    // the inside of the shirt is dark
"""
GEAR = NUMBERS.replace("NumberMap", "HatMap") + """
float4 c = Texture2DSample(Color, ColorSampler, U); float3 orm = Texture2DSample(ORM, ORMSampler, U).rgb;
float3 n = UnpackNormalMap(Texture2DSample(Normal, NormalSampler, U)).xyz;
c.rgb = lerp(c.rgb, NumberColor.rgb, ink.r*m.b);
float shell = Masked*(1. - smoothstep(.80, .97, c.a)); float3 art = Texture2DSample(Mask, MaskSampler, V).rgb; // the goalie's own mask
c.rgb = lerp(c.rgb, art, shell);
float2 grid = floor(V*float2(3000., 1500.)), gw = abs(DDX(V)) + abs(DDY(V));
float spark = shell*Coat.z*smoothstep(.72, 1., frac(sin(dot(grid, float2(127.1, 311.7)))*43758.5453))*smoothstep(.0016, .0003, max(gw.x, gw.y)); // metal flake
c.rgb += spark*(.10 + .55*art);
Bump = normalize(lerp(n, float3(0., 0., 1.), shell*.30));                            // a lacquered shell is smooth
Rough = clamp(lerp(orm.g, Coat.x*(1. - .5*spark), shell), .04, 1.); Metal = lerp(orm.b, min(1., Coat.y + spark*.25), shell); Shade = orm.r;
return c.rgb;
"""
SKIN = """
float3 c = Texture2DSample(Map, MapSampler, U).rgb*Color.rgb; float w, h; Map.GetDimensions(w, h); float2 d = 1./float2(w, h);
float l = dot(c, .333), lx = dot(Texture2DSample(Map, MapSampler, U + float2(d.x, 0.)).rgb, .333), ly = dot(Texture2DSample(Map, MapSampler, U + float2(0., d.y)).rgb, .333);
Bump = normalize(float3(clamp((lx - l)*1.6, -.35, .35), clamp((ly - l)*1.6, -.35, .35), 1.)); // brows, stubble and pores stand out a little
Rough = clamp(Roughness + (.25 - l)*.25, .34, .70);
return c;
"""

# ---- glass, nets, light ----------------------------------------------------------------------------------------------
CORDS = """
float3 d = 0.; float a = U.x + U.y, b = U.x - U.y;                                   // a diamond every 4 cm, cord 4 mm thick
float wa = max((abs(DDX(a)) + abs(DDY(a)))*5.657, 1e-4), wb = max((abs(DDX(b)) + abs(DDY(b)))*5.657, 1e-4);
float ka = saturate((.0751*.5 + wa*.5 - abs(frac(a*8. + .5) - .5)*.7071)/wa), kb = saturate((.0751*.5 + wb*.5 - abs(frac(b*8. + .5) - .5)*.7071)/wb);
ka = lerp(ka, .15, smoothstep(.35, .9, wa)); kb = lerp(kb, .15, smoothstep(.35, .9, wb)); // too far to see the holes
return 1. - (1. - ka)*(1. - kb);
"""
FX = """
Alpha = Tint_A*smoothstep(1., 0., dot(U, U));
return pow(max(Tint, 0.), 2.2)*Nits;
"""

# ---- the crowd ---------------------------------------------------------------------------------------------------------
FAN = """
struct FHash { float of(float n) { return frac(sin(n)*43758.5453); } float turn(float a) { return a - 6.28319*floor(a/6.28319); } };
FHash q1; static const float NECK[24] = { %s };
bool head = Part.x > .5; float3 local = head ? float3((U.x - .5)*34., 0., 100. + (1. - U.y)*34.) : float3((U.x - .5)*128., 0., (1. - U.y)*240.);
float3 base = (P - local)*.01, eye = Eye*.01, puck = eye + Puck.xyz*.01; float2 to = eye.xy - base.xy; float time = Mood.w;
float cam = atan2(to.x, to.y), off = abs(q1.turn(cam - Facing + 9.42478) - 3.14159);
float slow = floor(time*(.35 + .25*Ph) + Ph*17.), q = q1.of(slow*1.7 + Ph*91.);
float pose = q < .16 ? 2. : 0.;                                                      // 0 at rest, 1 clapping, 2 leaning in, 3 on their feet
if (Mood.x > Eager*.9 + .08) pose = q < .5 ? 2. : 1.;
if (Mood.y > Eager) pose = 3.;
if (Mood.z > .5 + Eager*.5) pose = q < .3 ? 0. : 2.;
bool clap = pose > .5 && pose < 1.5;
float hop = pose > 2.5 ? abs(sin(time*(5. + Ph*3.) + Ph*40.))*.10*Mood.y : clap ? abs(sin(time*(9. + Ph*3.) + Ph*40.))*.015 : 0.;
float2 rt = float2(cos(cam), -sin(cam)), fw = float2(sin(cam), cos(cam)); float3 at;
if (!head) {
  at = base + float3(rt*((U.x - .5)*1.28), (1. - U.y)*2.40 + hop);
  float ps = clap && sin(time*(9. + Ph*3.) + Ph*40.) > .2 ? 0. : pose; Where = float4((Who + U.x)/6., (ps + U.y)/4., 0., 0.);
} else {
  float2 tp = puck.xy - base.xy; float lag = .22*sin(time*.6 + Ph*50.)*(1. - min(1., Mood.x*2.)), look = q > .93 ? cam + (Ph - .5)*2. : atan2(tp.x, tp.y) + lag;
  float y = q1.turn(look - cam + 9.42478) - 3.14159, col = clamp(floor(degrees(y)/20. + 4.), 0., 7.);
  at = base + float3(rt*((U.x - .5)*.34) + fw*.03, NECK[int(Who + .5)*4 + int(pose + .5)] + .02 + (.5 - U.y)*.34 + hop);
  Where = float4((col + U.x)/8., (Who + U.y)/6., 1., 0.);
}
float lit = exp(-max(0., base.z - .4)*.16);
Lit = House.rgb*(.45 + 1.25*lit)*lerp(1., .16, smoothstep(1.35, 1.9, off)) + Lights.rgb*(.4 + .6*q1.of(floor(time*7.) + Ph*33.));
return (at - base)*100. - local;
"""
FAN_SKIN = """
float4 body = Texture2DSample(Body, BodySampler, Where.xy), face = Texture2DSample(Face, FaceSampler, Where.xy); float m = Texture2DSample(Shirts, ShirtsSampler, Where.xy).r;
body.rgb = lerp(body.rgb, Shirt*(dot(body.rgb, .333)*1.9), m); float4 c = Where.z < .5 ? body : face; Alpha = c.a;
return lerp(dot(c.rgb, .333).xxx, c.rgb, .80)*Lit;
"""


# ---- the town outside ----------------------------------------------------------------------------------------------------
CITY = """
struct FTown {
  float h1(float2 a) { float3 q = frac(a.xyx*.1031); q += dot(q, q.yzx + 33.33); return frac((q.x + q.y)*q.z); }
  float n1(float2 a) { float2 i = floor(a), f = frac(a); f *= f*(3. - 2.*f); return lerp(lerp(h1(i), h1(i + float2(1., 0.)), f.x), lerp(h1(i + float2(0., 1.)), h1(i + 1.), f.x), f.y); }
  float gauss(float a) { return exp(-a*a); }
  float3 away(float3 c, float d, float y) { float k = 1. - exp(-d*.00072*exp(-max(y, 0.)*.0035)); return lerp(c, float3(.105, .100, .155) + float3(.10, .045, .010)*exp(-max(y, 0.)*.02), k); } // the evening's haze
  float3 lane(float2 a, float id, float m, float px, float t) {                       // one lane of a street: white lamps come, red lamps go
    float2 e = float2(id, m), g = float2(id*3., m + 5.); float mid = m*3.6 - 5.4, dir = m < 1.5 ? 1. : -1., v = 9. + 4.*h1(e), gap = 26. + 22.*h1(g), x = a.x - dir*t*v, i = floor(x/gap); e = float2(i, id + m*7.); float jit = h1(e);
    float here = step(jit, .62), f = (frac(x/gap) - .5)*gap + (jit - .3)*9., w = max(.55, px*.6), l = max(.6, px*.7), ahead = (f - 2.2*dir)*dir;
    float pair = gauss((a.y - mid - .7)/w) + gauss((a.y - mid + .7)/w), pool = gauss((a.y - mid)/2.2)*smoothstep(0., 3., ahead)*exp(-max(ahead, 0.)/7.);
    return here*(float3(2.6, 2.4, 2.0)*gauss(ahead/l)*pair*.55/w + float3(2.2, .12, .06)*gauss((f + 2.2*dir)/l)*pair*.55/w + float3(.30, .27, .20)*pool);
  }
  float3 cars(float2 a, float id, float px, float t) { return lane(a, id, 0., px, t) + lane(a, id, 1., px, t) + lane(a, id, 2., px, t) + lane(a, id, 3., px, t); }
};
FTown town; const float3 p = float3(P.x, P.z - 300000., P.y)*.01, eye = float3(Eye.x, Eye.z - 300000., Eye.y)*.01, n = normalize(N.xzy); // metres, y up; the town stands three kilometres over the rink
const int part = int(Part + .5); const float d = length(p - eye), t = Time, run = U.x + V.x; const float2 low = p.xz; float3 c = 0.; Alpha = 1.;
const float2 step1 = abs(DDX(U)) + abs(DDY(U)); const float side = abs(n.x) > .5 ? p.z : p.x;
float2 at = part == 5 ? float2(-(run/72. + t*.006), 1. - U.y) : part == 6 ? low/44. + .5 : U; const float4 map = Texture2DSample(Map, MapSampler, at);
if (part == 0) {                                                                      // the sky
  float3 a = normalize(p); float y = max(a.y, 0.), west = pow(max(dot(normalize(a.xz + 1e-5), normalize(float2(-.45, -.82)))*.5 + .5, 0.), 3.);
  c = lerp(float3(.030, .045, .105), float3(.110, .115, .200), exp(-y*5.)) + float3(.95, .34, .10)*west*exp(-y*9.)*.75 + float3(.55, .16, .28)*west*exp(-y*4.)*.22;
  float2 q = a.xz/(max(a.y, -.1) + .16); float cl = town.n1(q*1.1 + t*.004)*.55 + town.n1(q*2.7 - t*.006)*.28 + town.n1(q*6.1)*.17, k = smoothstep(.48, .78, cl)*smoothstep(0., .10, y);
  c = lerp(c, c*.55 + float3(.55, .20, .12)*west*exp(-y*4.)*.5 + float3(.045, .040, .055), k*.85); c += step(.9965, town.h1(floor(a.xz/(max(a.y, 0.) + .4)*260.)))*(1. - k)*smoothstep(.18, .5, y)*.35;
  return town.away(c, 1800.*(1. - smoothstep(0., .16, y)), y*900.)*Nits;
} else if (part == 1) {                                                               // streets, the square, the water
  float px = d*.0011; float2 b = low/92., id = floor(b + .5), q = (b - id)*92., road = 46. - abs(q), rid = floor(b) + .5, across = low - rid*92.; bool sq = max(abs(low.x), abs(low.y)) < 127.;
  float wet = town.n1(low*.35)*.6 + town.n1(low*1.3)*.4; c = float3(.045, .046, .055)*(.7 + .6*wet);
  if (!sq && low.y < 542.8) {
    bool a = road.x < 11., e = road.y < 11.;
    if (a || e) {
      c = float3(.022, .023, .029)*(.7 + .7*wet);
      if (a != e) { float2 s = a ? float2(low.y, across.x) : float2(low.x, across.y); c += .16*smoothstep(.22 + px, .12, abs(s.y))*step(.5, frac(s.x/7.))*smoothstep(400., 60., d) + town.cars(s, a ? rid.x*2. + 100. : rid.y*2. + 301., px, t); }
      else { float z = max(abs(across.x), abs(across.y)); c += .10*step(.5, frac((abs(across.x) > abs(across.y) ? across.y : across.x)/1.6))*step(8.6, z)*step(z, 10.6)*smoothstep(260., 60., d); }
    }
    float w = (road.x < road.y ? low.y : low.x) + 11.5; float2 l = float2(min(road.x, road.y) - 12.2, w - 23.*floor(w/23.) - 11.5); float lamp = dot(l, l);
    c += float3(1., .60, .28)*exp(-lamp/60.)*.20 + float3(1.9, 1.25, .65)*exp(-lamp/max(.5, px*px*1.2))*min(1., .8/max(px, .4));
  } else if (sq) {                                                                    // paving in rings round the arena, light from the glass and the ribbon
    float r = length(low*float2(.80, 1.)), ring = smoothstep(.10 + px, .04, abs(frac(r/6.) - .5)*6.), spoke = smoothstep(.12 + px, .05, abs(frac(atan2(low.y, low.x)*12./3.14159) - .5)*r*.26), glow = exp(-max(r - 60., 0.)/16.);
    c = float3(.090, .092, .105)*(.75 + .5*wet) - .02*max(ring, spoke*.6)*smoothstep(220., 60., d) + (float3(1., .82, .58)*.30 + B.rgb*.34)*glow*(.75 + .5*wet);
    float2 l = low + 14.; l = l - 28.*floor(l/28.) - 14.; c += float3(1., .85, .62)*exp(-dot(l, l)/26.)*.14*step(72., r);
  } else {                                                                            // the harbour gives back what stands behind it
    float2 w = low*float2(.12, .5) + float2(0., t*.25); float rip = town.n1(w) + .5*town.n1(w*2.7 + 3.) - .75, col = floor(low.x/5.), str = town.h1(float2(col, 2.)), far = exp(-(low.y - 542.8)/(60. + 160.*town.h1(float2(col, 9.))));
    c = float3(.030, .036, .060) + float3(.13, .085, .075)*(.5 + .5*rip) + lerp(float3(1., .62, .30), float3(.6, .8, 1.), step(.75, str))*step(.45, str)*far*max(0., .5 + rip*1.5)*.5; c *= .8 + .4*smoothstep(0., 3., low.y - 542.8);
  }
  return town.away(c, d, 0.)*Nits;
} else if (part == 2) {                                                               // buildings: U.x is a number of their own, V their height and foot
  float s = floor(U.x*16. + .5)/16., lit = dot(n, normalize(float3(-.45, .35, -.82)))*.5 + .5, base = exp(-max(p.y, 0.)/14.);
  float3 wall = lerp(float3(.055, .060, .078), float3(.115, .082, .070), town.h1(float2(s, 3.)))*(.35 + .9*lit) + float3(1., .62, .30)*.085*base*(.6 + .8*town.n1(low*.03));
  float kind = town.h1(float2(s, 7.)); float2 size = float2(kind < .35 ? 1.6 : kind < .7 ? 3.0 : 5.5, kind < .7 ? 3.4 : 3.8), q = float2(side, p.y)/size, id = floor(q), f = frac(q), w = PX/size;
  if (s < -1.5) c = wall*.8;
  else if (s < 0.) c = .03 + float3(2.4, .10, .05)*smoothstep(.96, .98, (p.y - V.y)/max(V.x, 1.))*(.35 + .65*step(.5, frac(t*.45 + U.y)));       // the red lamp on a mast
  else if (n.y > .5) c = float3(.030, .032, .040) + .05*float3(.9, .95, 1.1)*town.n1(low*.22);                                                       // roofs with a little snow
  else {
    float room = town.h1(id + floor(s*7.) + (abs(n.x) > .5 ? 31. : 0.)), storey = town.h1(float2(id.y, s*3. + 1.)), on = step(room, .30 + .34*step(.72, storey)*step(.5, kind) + .12*base);
    float2 e = kind < .7 ? float2(.20, .24) : float2(.05, .16), o = smoothstep(e - w, e + w, f)*(1. - smoothstep(1. - e - w, 1. - e + w, f)); float mush = smoothstep(.35, 1.1, max(w.x, w.y)), pane = lerp(o.x*o.y, (1. - 2.*e.x)*(1. - 2.*e.y), mush); on = lerp(on, .36, mush);
    float3 warm = lerp(float3(1.0, .68, .36), float3(.80, .90, 1.0), step(.72, town.h1(float2(s, 11.) + id*.013))), sky = lerp(float3(.16, .11, .15), float3(.05, .07, .14), saturate(p.y/160.))*(.4 + .8*lit); // glass gives back the evening
    c = lerp(wall, sky*.55, pane*.8) + warm*pane*on*lerp(.25 + 1.5*pow(town.h1(id*1.7 + s), 3.), .55, mush)*1.05;
    float crown = smoothstep(V.y + V.x - 5., V.y + V.x - 4., p.y)*step(.80, town.h1(float2(s, 19.)))*step(60., V.x); c += crown*lerp(float3(.35, .75, 1.3), float3(1.3, .55, .25), town.h1(float2(s, 23.)));
  }
} else if (part == 3) {                                                               // the glass hall: people and stairs behind it, fins in front
  float2 q = float2(run/2.4, p.y/4.2), i = floor(q), f = frac(q), w = float2(step1.x/2.4, PX.y/4.2); float bar = max(smoothstep(.05 + w.x, .03, min(f.x, 1. - f.x)), smoothstep(.035 + w.y, .02, min(f.y, 1. - f.y)));
  float shop = town.h1(float2(floor(run/9.), i.y)); c = lerp(float3(1.05, .74, .42), float3(.95, .88, .78), shop)*(.34 + .55*town.n1(float2(run*.16, i.y*3.)))*(1. - .25*f.y); c = lerp(c, B.rgb*1.1, step(.86, shop)*.7);
  float2 m = float2(run/1.15 + t*.15*sin(i.y + 1.), f.y*4.2); float who = town.h1(float2(floor(m.x), i.y + 3.)); c *= 1. - .62*step(who, .55)*smoothstep(.34, .22, abs(frac(m.x) - .5))*step(m.y, 1.55 + .3*who)*smoothstep(160., 40., d);
  c *= (1. - .8*bar)*(.8 + .35*smoothstep(8., 0., p.y));
} else if (part == 4) {                                                               // the bowl: folded metal with thin lines of light in the club's colour
  float f = frac(run/3.6 + .35*sin(U.y*3.14)), w = step1.x/3.6, fold = abs(f - .5)*2.; c = float3(.105, .112, .135)*(.45 + .9*(.5 + .5*n.y))*(.72 + .5*fold) + float3(.35, .17, .10)*max(dot(n, normalize(float3(-.45, .1, -.82))), 0.)*.5;
  c += B.rgb*smoothstep(.035 + w, .015, abs(f - .5))*(.35 + 1.1*(.55 + .45*sin(run*.05 - t*1.6)))*smoothstep(0., .15, U.y)*smoothstep(1., .85, U.y) + float3(1., .74, .45)*.12*smoothstep(.25, 0., U.y);
} else if (part == 5) {                                                               // the ribbon of light
  c = lerp(A.rgb*.35 + .02, map.rgb*1.7, map.a)*lerp(1., .82 + .18*step(.25, frac(run*4.))*step(.25, frac(U.y*36.)), smoothstep(60., 15., d)) + B.rgb*1.4*max(smoothstep(.05, .02, U.y), smoothstep(.95, .98, U.y));
} else if (part == 6) {                                                               // the roof and its crest
  float f = abs(frac(U.x) - .5)*2., w = step1.x*2.; c = (float3(.125, .135, .165)*(.55 + .6*town.n1(low*.09)) + float3(.30, .14, .10)*max(dot(n, normalize(float3(-.6, .35, -.72))), 0.)*.35)*(1. - .30*smoothstep(1. - .10 - w, 1., f)*(1. - U.y)) + B.rgb*.9*smoothstep(.02, 0., U.y);
  if (max(abs(low.x), abs(low.y)) < 22.) c = lerp(c, map.rgb*.85, map.a); float2 l = abs(low) - float2(38., 26.); c += float3(2.2, .12, .06)*exp(-dot(l, l)*.8)*step(.5, frac(t*.5));
} else if (part == 7) c = float3(.09, .095, .115) + float3(1., .80, .52)*.9*step(n.y, -.5)*(.6 + .4*step(.5, frac(p.x/3.))) + B.rgb*1.5*step(.5, n.z)*smoothstep(.45, .35, abs(p.y - 8.75)); // the canopy
else if (part == 8) c = float3(.12, .125, .14) + float3(1., .78, .50)*.35*smoothstep(3., 8.5, p.y);
else if (part == 9) { c = map.rgb*2.*map.a + B.rgb*.25*(1. - map.a); Alpha = map.a; }  // the arena's name over the doors
else c = pow(max(Tint, 0.), 2.2)*U.x;                                                 // people, trees and lamp posts bring their own colours
return town.away(c, d, p.y)*Nits;
"""
WALK = """
float t = Time*1.25 + Own.x*60., go = t - 34.*floor(t/34.), s = sin(Time*5.5 + Own.x*40.);   // everybody who walks goes 34 metres to the doors, over and over
float2 to = Way*(go + Own.y*s); return float3(to, .03*abs(s)*dot(Way, Way))*100.*step(9.5, Part);
"""
PASSAGE = """
float3 a = float3(P.x - Door.x, P.z, Door.y - P.y)*.01, e = float3(Eye.x - Door.x, Eye.z, Door.y - Eye.y)*.01; a.z = -a.z; e.z = -e.z;  // a passage behind the doorway, drawn on one flat sheet
float3 d = normalize(a - e), w = (float3(d.x > 0. ? 1.6 : -1.6, d.y > 0. ? 3.4 : 0., -11.) - a)/d; float k = min(w.x, min(w.y, w.z)); float3 h = a + d*k, c; float z = -h.z; // the eye's ray is followed to the wall it would meet
if (k == w.z) c = float3(1.5, 1.6, 1.7);
else if (k == w.x) c = float3(.035, .040, .050) + Color.rgb*1.6*(smoothstep(.05, .02, abs(h.y - 1.15)) + smoothstep(.05, .02, abs(h.y - 2.55)));
else if (h.y < 1.) c = .020 + float3(.5, .55, .6)*exp(-abs(h.x)*1.6)*.12*z/4.;
else c = .02 + float3(1.7, 1.8, 1.9)*step(.72, frac(z*.42 + .3))*smoothstep(.55, .45, abs(h.x));
return lerp(c, lerp(float3(.42, .47, .54), Color.rgb*.6, .25), (1. - exp(-k*.13))*(.75 + .25*sin(h.x*1.7 + h.y*2.1 + Time*.6)))*Nits;
"""


def plain(name, model="MSM_DEFAULT_LIT", rough=.5, **more):
    """A picture times a colour, with a roughness and a metal value."""
    k = Look(name, model=model, two_sided=True, **more)
    c = k.code("return Texture2DSample(Map, MapSampler, U).rgb*Color.rgb;", 3, U=k.uv(), Map=k.picture("Map", "T_White"), Color=k.vector("Color", (1, 1, 1, 1)))
    return k.to("MP_BASE_COLOR", c).to("MP_ROUGHNESS", k.number("Rough", rough)).to("MP_METALLIC", k.number("Metal", 0))


def build(necks):
    """Make them all. necks: how high the head sits for each kind of spectator in each pose."""
    P = PEOPLE
    plain("M_Surface", uses=P + HALL).done()
    plain("M_Eye", rough=.06, uses=P).done()

    k = Look("M_Skin", model="MSM_SUBSURFACE_PROFILE", uses=P)
    c = k.code(SKIN, 3, [("Bump", 3), ("Rough", 1)], U=k.uv(), Map=k.picture("Map", "T_Face_00"), Color=k.vector("Color", (1, 1, 1, 1)), Roughness=k.number("Rough", .5))
    k.to("MP_BASE_COLOR", c, "return").to("MP_NORMAL", c, "Bump").to("MP_ROUGHNESS", c, "Rough").to("MP_OPACITY", k.number("Depth", .75)).done()

    k = Look("M_Glow", model="MSM_UNLIT", two_sided=True, uses=HALL)
    c = k.code("return Texture2DSample(Map, MapSampler, float2(U.x + Time*Scroll, U.y)).rgb*Color.rgb*Nits;", 3, U=k.uv(), Time=k.node(unreal.MaterialExpressionTime), Map=k.picture("Map", "T_White"),
               Color=k.vector("Color", (1, 1, 1, 1)), Scroll=k.number("Scroll", 0), Nits=k.number("Nits", 420))
    k.to("MP_EMISSIVE_COLOR", c).done()

    clear = dict(blend="BLEND_TRANSLUCENT", two_sided=True, translucency_lighting_mode=one_of(unreal.TranslucencyLightingMode, "TLM_SURFACE_PER_PIXEL_LIGHTING"))
    k = Look("M_Glass", uses=P, **clear)
    c = k.code("return saturate(Clear + (1. - Clear)*.55*pow(1. - saturate(abs(Turn)), 5.));", 1, Clear=k.number("Opacity", .1), Turn=k.code("return dot(N, Way);", 1, N=k.node(unreal.MaterialExpressionPixelNormalWS), Way=k.node(unreal.MaterialExpressionCameraVectorWS)))
    k.to("MP_BASE_COLOR", *k.vector("Color", (.02, .03, .035, 1))[:1], "RGB").to("MP_OPACITY", c).to("MP_ROUGHNESS", k.number("Rough", .05)).done()

    k = Look("M_Cords", **clear)
    k.to("MP_BASE_COLOR", k.vector("Color", (.90, .92, .93, 1))[0], "RGB").to("MP_ROUGHNESS", k.number("Rough", .9)).to("MP_OPACITY", k.code(CORDS, 1, U=k.uv())).done()

    k = Look("M_Ice", tangent_space_normal=False)
    c = k.code(ICE, 3, [("Normal", 3), ("Rough", 1), ("Shine", 1)], P=k.world(), Way=k.node(unreal.MaterialExpressionCameraVectorWS), Art=k.picture("Art", "T_White"), Marks=k.picture("Marks", "T_Zero"),
               Grain=k.picture("Grain", "T_Ice_Grain"), Span=k.vector("Span", (62, 26.8, 0, 0)), Plain=k.number("Plain", 0))
    k.to("MP_BASE_COLOR", c, "return").to("MP_NORMAL", c, "Normal").to("MP_ROUGHNESS", c, "Rough").to("MP_SPECULAR", c, "Shine").done()

    white, none = (1, 1, 1, 1), (0, 0, 1, 1)
    k = Look("M_Jersey", model="MSM_CLOTH", two_sided=True, uses=P)
    c = k.code(JERSEY, 3, [("Bump", 3), ("Rough", 1), ("Shade", 1), ("Fuzz", 3)], U=k.uv(), Side=k.node(unreal.MaterialExpressionTwoSidedSign), Color=k.picture("Color", "T_White"), Normal=k.picture("Normal", "T_Skater_Jersey_N"),
               ORM=k.picture("ORM", "T_Skater_Jersey_ORM"), NumberMap=k.picture("NumberMap", "T_Zero"), Numbers=k.picture("Numbers", "T_Zero"), Numbered=k.number("Numbered", 0),
               Cell=k.vector("Cell", none), NumberColor=k.vector("NumberColor", white), EdgeColor=k.vector("EdgeColor", white))
    k.to("MP_BASE_COLOR", c, "return").to("MP_NORMAL", c, "Bump").to("MP_ROUGHNESS", c, "Rough").to("MP_AMBIENT_OCCLUSION", c, "Shade").to("MP_SUBSURFACE_COLOR", c, "Fuzz")
    k.to("MP_CUSTOM_DATA0", k.number("Sheen", .30)).done()

    k = Look("M_Gear", uses=P)
    c = k.code(GEAR, 3, [("Bump", 3), ("Rough", 1), ("Metal", 1), ("Shade", 1)], U=k.uv(), V=k.uv(1), Color=k.picture("Color", "T_White"), Normal=k.picture("Normal", "T_Skater_Gear_N"), ORM=k.picture("ORM", "T_Skater_Gear_ORM"),
               HatMap=k.picture("HatMap", "T_Zero"), Numbers=k.picture("Numbers", "T_Zero"), Numbered=k.number("Numbered", 0), Cell=k.vector("Cell", none), NumberColor=k.vector("NumberColor", white),
               Mask=k.picture("Mask", "T_White"), Masked=k.number("Masked", 0), Coat=k.vector("Coat", (.16, 0, 0, 0)))
    k.to("MP_BASE_COLOR", c, "return").to("MP_NORMAL", c, "Bump").to("MP_ROUGHNESS", c, "Rough").to("MP_METALLIC", c, "Metal").to("MP_AMBIENT_OCCLUSION", c, "Shade").done()

    k = Look("M_Stick", uses=P)
    c = k.code("return Texture2DSample(Color, ColorSampler, float2((Deck + U.x)/max(Decks, 1.), U.y)).rgb;", 3, U=k.uv(), Color=k.picture("Color", "T_White"), Decks=k.number("Decks", 1), Deck=k.number("Deck", 0))
    k.to("MP_BASE_COLOR", c).to("MP_ROUGHNESS", k.number("Rough", .42)).to("MP_METALLIC", k.number("Metal", .05)).done()

    k = Look("M_Fx", blend="BLEND_TRANSLUCENT", model="MSM_UNLIT", two_sided=True)
    v = k.node(unreal.MaterialExpressionVertexColor)
    c = k.code(FX, 3, [("Alpha", 1)], U=k.uv(), Tint=v, Tint_A=(v, "A"), Nits=k.number("Nits", 420))
    k.to("MP_EMISSIVE_COLOR", c, "return").to("MP_OPACITY", c, "Alpha").done()

    k = Look("M_Nothing", blend="BLEND_MASKED", uses=P)
    k.to("MP_OPACITY_MASK", k.number("Seen", 0)).done()

    k = Look("M_Crowd", blend="BLEND_MASKED", model="MSM_UNLIT", two_sided=True, uses=("INSTANCED_STATIC_MESHES",), opacity_mask_clip_value=.5)
    own = [k.node(unreal.MaterialExpressionPerInstanceCustomData, data_index=i) for i in range(4)]
    v = k.code(FAN % ", ".join(f"{h:.4f}" for h in necks), 3, [("Where", 4), ("Lit", 3)], P=k.world(), Eye=k.node(unreal.MaterialExpressionCameraPositionWS), U=k.uv(), Part=k.uv(1), Facing=own[0], Who=own[1], Ph=own[2], Eager=own[3],
               Puck=k.vector("Puck", (0, 0, 0, 0)), Mood=k.vector("Mood", (0, 0, 0, 0)), House=k.vector("House", (30, 32, 36, 0)), Lights=k.vector("Lights", (0, 0, 0, 0)))
    c = k.code(FAN_SKIN, 3, [("Alpha", 1)], Where=k.across(v, "Where"), Lit=k.across(v, "Lit"), Shirt=k.across(k.node(unreal.MaterialExpressionPerInstanceCustomData3Vector, data_index=5)),
               Body=k.picture("Body", "T_Crowd_Body"), Shirts=k.picture("Shirts", "T_Crowd_Mask"), Face=k.picture("Head", "T_Crowd_Head"))
    k.to("MP_EMISSIVE_COLOR", c, "return").to("MP_OPACITY_MASK", c, "Alpha").to("MP_WORLD_POSITION_OFFSET", v, "return").done()

    k = Look("M_City", blend="BLEND_MASKED", model="MSM_UNLIT", two_sided=True, opacity_mask_clip_value=.04)
    at, clock, part = k.world(), k.node(unreal.MaterialExpressionTime), k.number("Part", 0)
    size = k.code("float3 w = abs(DDX(P)) + abs(DDY(P)); return float2(max(w.x, w.y), w.z)*.01;", 2, P=at)
    c = k.code(CITY, 3, [("Alpha", 1)], P=at, Eye=k.node(unreal.MaterialExpressionCameraPositionWS), N=k.node(unreal.MaterialExpressionVertexNormalWS), U=k.uv(), V=k.uv(1), PX=size, Tint=k.node(unreal.MaterialExpressionVertexColor), Time=clock,
               Part=part, A=k.vector("A", (.02, .04, .10, 0)), B=k.vector("B", (.5, .3, .05, 0)), Map=k.picture("Map", "T_Zero"), Nits=k.number("Nits", 420))
    k.to("MP_EMISSIVE_COLOR", c, "return").to("MP_OPACITY_MASK", c, "Alpha").to("MP_WORLD_POSITION_OFFSET", k.code(WALK, 3, Way=k.uv(1), Own=k.uv(2), Time=clock, Part=part)).done()

    k = Look("M_Passage", model="MSM_UNLIT", two_sided=True)
    c = k.code(PASSAGE, 3, P=k.world(), Eye=k.node(unreal.MaterialExpressionCameraPositionWS), Time=k.node(unreal.MaterialExpressionTime), Door=k.vector("Door", (-1550, -1282, 0, 0)), Color=k.vector("Color", (1, 1, 1, 1)), Nits=k.number("Nits", 420))
    k.to("MP_EMISSIVE_COLOR", c).done()
