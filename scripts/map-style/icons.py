import sys
from PIL import Image, ImageDraw
OUT = sys.argv[1]  # 例: assets/map
S=4  # supersample
def tree(d, cx, cy, r, dark, mid, hi):
    d.ellipse([(cx-r)*S,(cy-r+3)*S,(cx+r)*S,(cy+r+3)*S], fill=dark)
    d.ellipse([(cx-r)*S,(cy-r)*S,(cx+r)*S,(cy+r)*S], fill=mid)
    d.ellipse([(cx-r*.55-r*.1)*S,(cy-r*.55-r*.1)*S,(cx-r*.55+r*.38)*S,(cy-r*.55+r*.38)*S], fill=hi)
def save(img, name, w, h):
    img.resize((w,h), Image.LANCZOS).save(f'{OUT}/{name}@2x.png')
# forest pattern (dense) 48x48 @2x
for name,(dark,mid,hi),trees in [
  ('pat-forest',('#3E8531','#4FA640','#7CCB5E'),[(12,12,10),(36,36,10),(36,8,7),(12,38,7)]),
  ('pat-park',('#4E9A3E','#5DB24A','#8AD36A'),[(14,14,9),(38,38,7)])]:
    W=48; im=Image.new('RGBA',(W*S,W*S),(0,0,0,0)); d=ImageDraw.Draw(im)
    for cx,cy,r in trees:
        for ox in (-W,0,W):
            for oy in (-W,0,W): tree(d,cx+ox,cy+oy,r,dark,mid,hi)
    save(im,name,W,W)
# houses pattern 64x64 @2x: two houses
W=64; im=Image.new('RGBA',(W*S,W*S),(0,0,0,0)); d=ImageDraw.Draw(im)
def house(x,y,roof):
    br='#6B3E1E'
    d.rectangle([x*S,(y+8)*S,(x+18)*S,(y+20)*S], fill='#FFF8E8', outline=br, width=int(1.6*S))
    d.polygon([((x-3)*S,(y+9)*S),((x+9)*S,(y-1)*S),((x+21)*S,(y+9)*S)], fill=roof, outline=br, width=int(1.6*S))
house(8,10,'#E2674A'); house(38,40,'#4F86C6')
save(im,'pat-houses',W,W)
# single tree icon 40x44 @2x
im=Image.new('RGBA',(40*S,44*S),(0,0,0,0)); d=ImageDraw.Draw(im)
tree(d,20,18,15,'#3E8531','#4FA640','#7CCB5E'); save(im,'tree',40,44)
print('ok')
for name,roof in [('house-red','#E2674A'),('house-blue','#4F86C6'),('house-yellow','#E8B33A')]:
    im=Image.new('RGBA',(28*S,26*S),(0,0,0,0)); d=ImageDraw.Draw(im); br='#6B3E1E'
    d.rectangle([5*S,11*S,23*S,24*S], fill='#FFF8E8', outline=br, width=int(1.8*S))
    d.rectangle([12*S,17*S,16*S,24*S], fill=br)
    d.polygon([(2*S,12*S),(14*S,2*S),(26*S,12*S)], fill=roof, outline=br, width=int(1.8*S))
    save(im,name,28,26)
