# Put a fit into the game: python3 tools/fit/apply.py <poseName> [<model file> <hand key>] < close-hand output
# The pose goes into poses.js; the hand spec (when the fit printed one, not with "keep") into the model file.
import sys, re, json, os
name = sys.argv[1]
out = sys.stdin.read()
pose = json.loads(re.search(r'^pose: (.*)$', out, re.M).group(1))
hm = re.search(r'^hand: (.*)$', out, re.M)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../client/src/weapons/')
p = root + 'poses.js'; s = open(p).read()
line = '  ' + name + ': { ' + ', '.join(f'{k}: {json.dumps(v)}'.replace(',', ', ').replace(',  ', ', ') for k, v in pose.items()) + ' },'
s, n = re.subn(r'^  ' + name + r': \{.*\},?$', line, s, flags=re.M)
assert n == 1, 'pose not found'
open(p, 'w').write(s)
print(line)
if hm and len(sys.argv) > 3:
    hand = json.loads(hm.group(1))
    model, key = sys.argv[2:4]
    p = root + 'models/' + model; s = open(p).read()
    spec = f"{key}: {{ pose: '{name}', pos: {hand['pos']}, palm: {hand['palm']}, fingers: {hand['fingers']}, elbow: {hand['elbow']} }}".replace(',', ', ').replace(',  ', ', ')
    s, n = re.subn(r"^(\s*)" + key + r": \{ pose: '" + name + r"'.*\}(,?)$", lambda m: m.group(1) + spec + m.group(2), s, flags=re.M)
    assert n == 1, 'hand spec not found'
    open(p, 'w').write(s)
    print(spec)
