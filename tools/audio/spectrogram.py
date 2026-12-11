"""A spectrogram PNG beside a WAV (time across, 0-8 kHz up, log magnitude). Used by audio/render.mjs.

    python3 audio/spectrogram.py sound.wav      -> sound.png, and prints the loudest band per 0.25 s
"""
import sys, wave
import numpy as np
from PIL import Image

path = sys.argv[1]
with wave.open(path) as w:
    rate, n = w.getframerate(), w.getnframes()
    x = np.frombuffer(w.readframes(n), dtype=np.int16).reshape(-1, w.getnchannels()).mean(axis=1) / 32768.0
win, hop = 1024, 256
frames = [x[i:i + win] * np.hanning(win) for i in range(0, len(x) - win, hop)]
mag = np.abs(np.fft.rfft(np.array(frames), axis=1)).T              # (freq, time)
top = int(8000 / (rate / win))
db = 20 * np.log10(mag[:top] + 1e-6)
img = np.clip((db - db.max() + 60) / 60, 0, 1)[::-1]               # 60 dB under the loudest; low frequencies at the bottom
rgb = np.stack([img ** 0.6, img ** 1.2, img ** 2.4], axis=-1)       # dark blue to yellow-white
Image.fromarray((rgb * 255).astype(np.uint8)).resize((600, 300)).save(path[:-4] + '.png')
# the loudest frequency every quarter second while the sound lasts
step = int(0.25 * rate / hop)
loud = []
for i in range(0, mag.shape[1], step):
    seg = mag[:top, i:i + step]
    if seg.max() < 0.5: continue
    loud.append(f"{int(np.argmax(seg.max(axis=1)) * rate / win)}")
print('peaks Hz by 0.25 s: ' + ' '.join(loud[:12]))
