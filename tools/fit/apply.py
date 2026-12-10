# Put a fit's pose and hand spec into the game: python3 tools/fit/apply.py <poseName> <model file> <hand key> < close-hand output
import sys, re, json
name, model, key = sys.argv[1:4]
out = sys.stdin.read()
pose = json.loads(re.search(r'^pose: (.*)$', out, re.M).group(1))
hand = json.loads(re.search(r'^hand: (.*)$', out, re.M).group(1))
root = '/home/goncalo/Documents/GitHub/airblops/client/src/weapons/'
p = root + 'poses.js'; s = open(p).read()
line = f"  {name}: {json.dumps(pose, separators=(', ', ': ')).replace('\"', '')[1:-1].join(['{ ', ' }'])},"
line = '  ' + name + ': { ' + ', '.join(f'{k}: {json.dumps(v)}'.replace(',', ', ').replace(',  ', ', ') for k, v in pose.items()) + ' },'
s, n = re.subn(r'^  ' + name + r': \{.*\},?$', line, s, flags=re.M)
assert n == 1, 'pose not found'
open(p, 'w').write(s)
p = root + 'models/' + model; s = open(p).read()
spec = f"{key}: {{ pose: '{name}', pos: {hand['pos']}, palm: {hand['palm']}, fingers: {hand['fingers']}, elbow: {hand['elbow']} }}".replace(',', ', ').replace(',  ', ', ')
s, n = re.subn(r"^(\s*)" + key + r": \{ pose: '" + name + r"'.*\}$", lambda m: m.group(1) + spec, s, flags=re.M)
assert n == 1, 'hand spec not found'
open(p, 'w').write(s)
print(line); print(spec)
