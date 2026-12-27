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
