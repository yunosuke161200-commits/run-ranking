"""仮の効果音を合成して assets/sound/ に書き出す（本番の音ができるまでの置き換え用）。
使い方: python3 scripts/sound/make-placeholder.py
本番の音は同じファイル名で差し替えるだけでよい。"""
import wave
from pathlib import Path

import numpy as np

SR = 22050
OUT = Path(__file__).resolve().parents[2] / "assets" / "sound"
rng = np.random.default_rng(7)


def t(d):
    return np.arange(int(SR * d)) / SR


def env(n, a=0.005, r=0.1):
    e = np.ones(n)
    na, nr = max(1, int(SR * a)), max(1, int(SR * r))
    e[:na] = np.linspace(0, 1, na)
    e[-nr:] *= np.linspace(1, 0, nr)
    return e


def tone(f, d, vol=0.5, a=0.005, r=0.1, harm=(1.0, 0.4, 0.2)):
    x = t(d)
    f = np.broadcast_to(f, x.shape) if np.ndim(f) else f
    ph = 2 * np.pi * np.cumsum(f * np.ones_like(x)) / SR
    y = sum(h * np.sin((i + 1) * ph) for i, h in enumerate(harm))
    return y / sum(harm) * env(len(x), a, r) * vol


def noise(d, vol=0.5, r=0.1, lp=0.3):
    y = rng.standard_normal(int(SR * d))
    k = max(1, int(1 / lp))
    y = np.convolve(y, np.ones(k) / k, mode="same")
    return y / np.abs(y).max() * env(len(y), 0.002, r) * vol


def mix(*parts):
    n = max(off + len(p) for off, p in parts)
    y = np.zeros(n)
    for off, p in parts:
        y[off : off + len(p)] += p
    return y


def at(sec):
    return int(SR * sec)


def save(name, y):
    y = np.clip(y, -1, 1)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((y * 32767).astype("<i2").tobytes())


def sweep(f0, f1, d, **kw):
    return tone(np.linspace(f0, f1, int(SR * d)), d, **kw)


# --- HIT（2〜3種を回す） ---
for i, f in enumerate((180, 150, 210), start=1):
    save(f"hit{i}", mix((0, sweep(f * 1.6, f * 0.6, 0.16, vol=0.8, r=0.12)), (0, noise(0.05, 0.5, 0.04))))
# --- CRITICAL ---
save("critical", mix((0, sweep(260, 70, 0.4, vol=0.9, r=0.3)), (0, noise(0.12, 0.7, 0.1)), (at(0.05), tone(1320, 0.5, 0.3, r=0.45, harm=(1, 0.6, 0.3)))))
# --- 1kmチャイム ---
save("km", mix((0, tone(880, 0.7, 0.45, r=0.6)), (at(0.14), tone(1175, 0.9, 0.45, r=0.8))))
# --- ボスの窓が開く ---
save("boss_appear", mix((0, sweep(70, 110, 0.9, vol=0.7, r=0.5)), (0, noise(0.9, 0.2, 0.6, lp=0.05))))
# --- 一時停止 / 再開 ---
save("pause", sweep(660, 440, 0.2, vol=0.4, r=0.12))
save("resume", sweep(440, 660, 0.2, vol=0.4, r=0.12))
# --- タップ ---
save("tap", tone(1000, 0.05, 0.25, a=0.002, r=0.04, harm=(1,)))

# --- 宝箱 ---
shake = np.zeros(at(1.2))
for k in range(int(1.2 * 14)):
    s = at(k / 14)
    p = noise(0.07, 0.15 + 0.5 * k / 17, 0.05, lp=0.15)
    shake[s : s + len(p)] += p[: len(shake) - s]
save("chest_shake", shake)
save("chest_open", mix((0, noise(0.12, 0.5, 0.1, lp=0.2)), (0, sweep(200, 420, 0.2, vol=0.5, r=0.15)),
                       *[(at(0.06 + i * 0.05), tone(1568 * 2 ** (i / 6), 0.5, 0.25, r=0.45, harm=(1, 0.3))) for i in range(5)]))
for i in range(5):  # アイテム1個目〜5個目（音程が少しずつ上がる）
    save(f"item{i + 1}", mix((0, tone(660 * 2 ** (i / 12 * 2), 0.18, 0.5, a=0.003, r=0.14)), (at(0.05), tone(990 * 2 ** (i / 12 * 2), 0.2, 0.3, r=0.16))))
save("chest_done", mix((0, tone(784, 0.5, 0.4, r=0.4)), (at(0.09), tone(1047, 0.7, 0.4, r=0.6))))

# --- 虹（LEGENDARY!）: 溜め → 無音 → 爆発 → ファンファーレ の4素材 ---
# 溜め（暗転〜吸い込み〜震え。約7.5秒）。鼓動がだんだん速く大きくなる
d = 7.5
x = t(d)
drone = tone(55 + 20 * (x / d) ** 2, d, 0.35, a=1.0, r=0.2, harm=(1, 0.5, 0.25))
rise = tone(200 * 2 ** (3 * (x / d) ** 1.5), d, 0.22, a=2.0, r=0.1, harm=(1, 0.3))
beats, tcur, gap = [], 2.0, 0.9
while tcur < d - 0.2:
    k = min(1, (tcur - 2.0) / (d - 2.0))
    beats.append((at(tcur), sweep(90, 40, 0.18, vol=0.4 + 0.5 * k, r=0.15)))
    tcur += gap
    gap = max(0.28, gap * 0.9)
save("rainbow_charge", mix((0, drone), (0, rise), *beats))
# 無音は再生しない（約0.7秒、コード側で待つ）
save("rainbow_boom", mix((0, sweep(180, 30, 1.6, vol=0.95, r=1.2)), (0, noise(1.4, 0.8, 1.3, lp=0.2)), (at(0.02), tone(1760, 1.8, 0.3, r=1.7, harm=(1, 0.5, 0.3)))))
notes = [(523, 0), (659, 0.14), (784, 0.28), (1047, 0.42)]
save("rainbow_fanfare", mix(*[(at(o), tone(f, 1.6 - o, 0.4, r=1.0, harm=(1, 0.5, 0.3, 0.15))) for f, o in notes],
                            (at(0.42), tone(523, 1.4, 0.3, r=1.0)), (at(0.42), tone(1568, 1.4, 0.2, r=1.2))))

# --- ボス撃破 ---
save("victory", mix(*[(at(o), tone(f, 0.5, 0.4, r=0.35, harm=(1, 0.5, 0.2))) for f, o in [(523, 0), (659, 0.18), (784, 0.36), (1047, 0.6)]],
                    (at(0.6), tone(1047, 1.8, 0.4, r=1.5)), (at(0.6), tone(784, 1.8, 0.3, r=1.5))))
print("done", len(list(OUT.glob("*.wav"))), "files")
