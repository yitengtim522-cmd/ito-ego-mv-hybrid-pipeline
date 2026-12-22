"""
Template: Local 1080p / 24fps hybrid MV compositor (AI video clips + 2.5D static frames + spatial zoom transitions + karaoke lyrics).

Dependencies:
    pip install pillow
    ffmpeg / ffprobe in PATH
"""
import math
import random
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

# --- Configurable Project Paths & Render Specs ---
WORK_DIR = Path("./workspace")
AUDIO_FILE = WORK_DIR / "audio" / "clip.mp3"
OUT_VIDEO = WORK_DIR / "renders" / "output_1080p.mp4"
OUT_VIDEO.parent.mkdir(parents=True, exist_ok=True)

W, H = 1920, 1080
FPS = 24
DURATION = 30.0
TOTAL_FRAMES = int(DURATION * FPS)

# Replace with any local CJK font path on your machine
FONT_PATH = r"C:\Windows\Fonts\NotoSerifSC-VF.ttf"

def load_font(path: str, size: int, weight: int = 600):
    font = ImageFont.truetype(path, size)
    try:
        font.set_variation_by_axes([weight])
    except Exception:
        pass
    return font

def ease_in_out(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)

def load_cover(path: Path, scale_factor: float = 1.18) -> Image.Image:
    im = Image.open(path).convert("RGB")
    tw, th = int(W * scale_factor), int(H * scale_factor)
    src_ratio, dst_ratio = im.width / im.height, tw / th
    if src_ratio > dst_ratio:
        new_h, new_w = th, int(th * src_ratio)
    else:
        new_w, new_h = tw, int(tw / src_ratio)
    im = im.resize((new_w, new_h), Image.Resampling.LANCZOS)
    left, top = (new_w - tw) // 2, (new_h - th) // 2
    return im.crop((left, top, left + tw, top + th))

def extract_video_frames(mp4_path: Path, max_frames: int) -> list[Image.Image]:
    """Decode any MP4 clip into 1920x1080 / 24fps RGB PIL frames."""
    cmd = [
        "ffmpeg", "-v", "error",
        "-i", str(mp4_path),
        "-vf", f"fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}",
        "-frames:v", str(max_frames),
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-"
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", errors="ignore"))
    frame_bytes = W * H * 3
    n = len(res.stdout) // frame_bytes
    return [Image.frombytes("RGB", (W, H), res.stdout[i * frame_bytes:(i + 1) * frame_bytes]) for i in range(n)]

def render_ken_burns(src: Image.Image, progress: float, z0=1.0, z1=1.12, px0=-0.03, px1=0.03, py0=0.0, py1=0.0) -> Image.Image:
    eu = ease_in_out(progress)
    z = z0 + (z1 - z0) * eu
    px = px0 + (px1 - px0) * eu
    py = py0 + (py1 - py0) * eu
    sw, sh = src.size
    cw, ch = int(sw / z), int(sh / z)
    x0 = int(max(0, min(sw - cw, sw / 2 + px * sw - cw / 2)))
    y0 = int(max(0, min(sh - ch, sh / 2 + py * sh - ch / 2)))
    return src.crop((x0, y0, x0 + cw, y0 + ch)).resize((W, H), Image.Resampling.BILINEAR)

def composite_spatial_zoom(bg_frame: Image.Image, fg_frame: Image.Image, progress: float, target_y: float = 0.32) -> Image.Image:
    """Push camera into background focal area (e.g. a screen) and crossfade smoothly into foreground scene."""
    p = ease_in_out(progress)
    sz = 1.0 + 1.10 * p
    cw, ch = int(W / sz), int(H / sz)
    cx0, cy0 = (W - cw) // 2, int((H - ch) * target_y)
    bg_z = bg_frame.crop((cx0, cy0, cx0 + cw, cy0 + ch)).resize((W, H), Image.Resampling.BILINEAR)

    mz = 1.0 + 0.08 * (1.0 - p)
    mcw, mch = int(W / mz), int(H / mz)
    mx0, my0 = (W - mcw) // 2, (H - mch) // 2
    fg_z = fg_frame.crop((mx0, my0, mx0 + mcw, my0 + mch)).resize((W, H), Image.Resampling.BILINEAR)

    blend_t = max(0.0, min(1.0, (p - 0.20) / 0.70))
    return Image.blend(bg_z, fg_z, ease_in_out(blend_t))

def build_bottom_vignette(height: int = 260) -> Image.Image:
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for i in range(height):
        alpha = int(155 * ((i / height) ** 1.6))
        d.line([(0, H - height + i), (W, H - height + i)], fill=(20, 14, 8, alpha))
    return ov

def start_ffmpeg_pipe(out_mp4: Path, audio_path: Path, log_path: Path):
    """Important: always redirect stderr to a file or DEVNULL to avoid Windows 4KB pipe deadlock."""
    log_fp = open(log_path, "wb")
    cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-i", str(audio_path),
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart",
        str(out_mp4)
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=log_fp)
    return proc, log_fp

if __name__ == "__main__":
    print("Template module loaded. Import helpers or customize timeline segments for your project.")
